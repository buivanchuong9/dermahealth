import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Slider, Space, Spin, Switch, Typography } from "antd";
import { Focus, RotateCcw } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CameraView } from "./logic";
import type { CameraPose, ViewerLink } from "./viewerLink";
import styles from "./Lesion3d.module.scss";

const { Text } = Typography;
const FIELD_OF_VIEW = 35;

interface Scene {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  root: THREE.Group;
  surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  overlay: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
  render: () => void;
}

interface Display {
  reliefWeight: number;
  showMask: boolean;
  wireframe: boolean;
}

/** Tinted lesion area with a solid outline, mapped with the same UVs as the photo. */
async function maskTexture(mask: Blob): Promise<THREE.CanvasTexture> {
  const bitmap = await createImageBitmap(mask);
  const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const image = context.getImageData(0, 0, width, height);
  const inside = new Uint8Array(width * height);
  for (let i = 0; i < inside.length; i++) inside[i] = image.data[i * 4] > 127 ? 1 : 0;
  const edge = Math.max(2, Math.round(Math.max(width, height) / 450));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const boundary =
        inside[i] === 1 &&
        (x < edge || y < edge || x >= width - edge || y >= height - edge ||
          !inside[i - edge] || !inside[i + edge] ||
          !inside[i - edge * width] || !inside[i + edge * width]);
      image.data.set([46, 196, 182, boundary ? 255 : inside[i] ? 56 : 0], i * 4);
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function fitCamera(scene: Scene) {
  const box = new THREE.Box3().setFromObject(scene.root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const half = Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
  const distance = Math.max(size.y / 2 / half, size.x / 2 / half / scene.camera.aspect) * 1.15;
  scene.camera.up.set(0, 1, 0);
  scene.camera.zoom = 1;
  scene.camera.position.set(centre.x, centre.y - distance * 0.35, centre.z + distance * 0.94);
  scene.controls.target.copy(centre);
  scene.camera.updateProjectionMatrix();
  scene.controls.update();
  scene.render();
}

function applyPose(scene: Scene, pose: CameraPose) {
  scene.camera.up.fromArray(pose.up);
  scene.camera.position.fromArray(pose.position);
  scene.camera.zoom = pose.zoom;
  scene.controls.target.fromArray(pose.target);
  scene.camera.updateProjectionMatrix();
  scene.controls.update();
  scene.render();
}

function readPose(scene: Scene): CameraPose {
  const round = (values: number[]) => values.map((value) => Math.round(value * 1e5) / 1e5);
  return {
    position: round(scene.camera.position.toArray()),
    target: round(scene.controls.target.toArray()),
    up: round(scene.camera.up.toArray()),
    zoom: scene.camera.zoom,
  };
}

export function SurfaceViewer({
  model,
  mask,
  initialView,
  onViewChange,
  link,
  name = "single",
  modelScale = 1,
}: {
  model: Blob;
  mask?: Blob;
  initialView?: CameraView | null;
  /** Called after the user changes the camera or a display option. */
  onViewChange?: (view: CameraView) => void;
  link?: ViewerLink;
  name?: string;
  modelScale?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [display, setDisplay] = useState<Display>({
    reliefWeight: initialView?.reliefWeight ?? 1,
    showMask: initialView?.showMask ?? false,
    wireframe: initialView?.wireframe ?? false,
  });
  // Latest values for the three.js callbacks, which outlive a render.
  const latest = useRef({ display, onViewChange, link, name, initialView });
  useEffect(() => {
    latest.current = { ...latest.current, display, onViewChange, link, name };
  }, [display, onViewChange, link, name]);

  const report = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    latest.current.onViewChange?.({ ...readPose(scene), ...latest.current.display });
  }, []);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      queueMicrotask(() => setState("error"));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x0f172a);
    container.appendChild(renderer.domElement);

    const world = new THREE.Scene();
    // Mostly ambient so photo colours stay close to the original.
    world.add(new THREE.AmbientLight(0xffffff, 2.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(-0.6, 0.8, 1);
    world.add(sun);
    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.001, 100);
    camera.position.set(0, 0, 2);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.minDistance = 0.03;
    controls.maxDistance = 8;
    controls.zoomToCursor = true;
    const render = () => renderer.render(world, camera);

    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = container;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      render();
    });
    resize.observe(container);

    let leave: (() => void) | undefined;
    let applyingRemote = false;
    let userActive = false;
    let wheelTimer: number | undefined;
    const publish = () => {
      render();
      const scene = sceneRef.current;
      if (scene && !applyingRemote && userActive) {
        latest.current.link?.publish(latest.current.name, readPose(scene));
      }
    };
    controls.addEventListener("change", publish);
    controls.addEventListener("start", () => {
      userActive = true;
    });
    controls.addEventListener("end", () => {
      // A wheel step fires its change after "start" and ends at once.
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        userActive = false;
        report();
      }, 150);
    });

    const loader = new GLTFLoader();
    // The default ImageBitmapLoader fetches blob: URLs, which the app's CSP
    // (connect-src 'self') refuses. An <img> based loader is allowed.
    loader.register((parser) => {
      (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader =
        new THREE.TextureLoader();
      return { name: "DH_image_element_textures" };
    });

    void (async () => {
      try {
        const gltf = await loader.parseAsync(await model.arrayBuffer(), "");
        const overlayTexture = mask ? await maskTexture(mask) : null;
        if (disposed) return;
        const root = gltf.scene;
        root.scale.setScalar(modelScale);
        const surface = root.getObjectByName("observed_surface") as Scene["surface"];
        if (surface.material.map) {
          surface.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        }
        let overlay: Scene["overlay"] = null;
        if (overlayTexture) {
          overlay = new THREE.Mesh(
            surface.geometry,
            new THREE.MeshBasicMaterial({
              map: overlayTexture,
              transparent: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -2,
            }),
          );
          overlay.morphTargetInfluences = surface.morphTargetInfluences;
          surface.parent!.add(overlay);
        }
        world.add(root);
        const scene: Scene = { renderer, camera, controls, root, surface, overlay, render };
        sceneRef.current = scene;
        const { display: shown, initialView: saved } = latest.current;
        surface.morphTargetInfluences![0] = shown.reliefWeight;
        surface.material.wireframe = shown.wireframe;
        if (overlay) overlay.visible = shown.showMask;
        if (saved) applyPose(scene, saved);
        else fitCamera(scene);
        leave = latest.current.link?.join(latest.current.name, (pose) => {
          applyingRemote = true;
          applyPose(scene, pose);
          applyingRemote = false;
        });
        setState("ready");
      } catch (error) {
        console.error("Cannot display the lesion model", error);
        if (!disposed) setState("error");
      }
    })();

    return () => {
      disposed = true;
      window.clearTimeout(wheelTimer);
      leave?.();
      resize.disconnect();
      controls.dispose();
      world.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const material = object.material as THREE.MeshStandardMaterial;
        material.map?.dispose();
        material.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
  }, [model, mask, modelScale, report]);

  const change = (patch: Partial<Display>) => {
    const next = { ...display, ...patch };
    setDisplay(next);
    latest.current.display = next;
    const scene = sceneRef.current;
    if (!scene) return;
    scene.surface.morphTargetInfluences![0] = next.reliefWeight;
    scene.surface.material.wireframe = next.wireframe;
    if (scene.overlay) scene.overlay.visible = next.showMask;
    scene.render();
    report();
  };

  const fit = (resetDisplay: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    fitCamera(scene);
    if (resetDisplay) change({ reliefWeight: 1, showMask: false, wireframe: false });
    else report();
    latest.current.link?.publish(latest.current.name, readPose(scene));
  };

  return (
    <div className={styles.viewer}>
      <div ref={host} className={styles.canvas} data-testid="lesion-viewer" data-state={state}>
        {state === "loading" && <Spin className={styles.overlayState} />}
        {state === "error" && (
          <Alert
            className={styles.overlayState}
            type="error"
            message="Không hiển thị được mô hình 3D (trình duyệt cần hỗ trợ WebGL)."
          />
        )}
      </div>
      <div className={styles.toolbar}>
        <Space size={6}>
          <Button size="small" icon={<Focus size={14} />} onClick={() => fit(false)}>
            Vừa khung
          </Button>
          <Button size="small" icon={<RotateCcw size={14} />} onClick={() => fit(true)}>
            Đặt lại
          </Button>
        </Space>
        <label className={styles.toggle}>
          <Switch size="small" checked={display.showMask} disabled={!mask} onChange={(showMask) => change({ showMask })} />
          Vùng tổn thương
        </label>
        <label className={styles.toggle}>
          <Switch size="small" checked={display.wireframe} onChange={(wireframe) => change({ wireframe })} />
          Lưới
        </label>
        <div className={styles.relief}>
          <Text type="secondary">Độ nổi minh hoạ</Text>
          <Slider
            min={0}
            max={2}
            step={0.1}
            value={display.reliefWeight}
            onChange={(reliefWeight) => change({ reliefWeight })}
            tooltip={{ formatter: (value) => `${Math.round((value ?? 0) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
