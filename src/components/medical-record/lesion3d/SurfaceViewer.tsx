import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Segmented, Slider, Space, Spin, Switch, Typography } from "antd";
import { Focus, Maximize, Minimize, RotateCcw } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CameraView } from "./logic";
import type { CameraPose, ViewerLink } from "./viewerLink";
import styles from "./Lesion3d.module.scss";

const { Text } = Typography;
const FIELD_OF_VIEW = 35;

/** Camera directions around the surface, which faces +Z. */
const VIEWS = {
  top: { label: "Nhìn từ trên", direction: [0, 0, 1] },
  tilt: { label: "Nhìn nghiêng", direction: [0.55, -0.55, 0.63] },
  side: { label: "Nhìn ngang", direction: [1, 0, 0.04] },
  under: { label: "Nhìn từ dưới", direction: [0, 0, -1] },
} as const;
type ViewName = keyof typeof VIEWS;

interface Scene {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  root: THREE.Group;
  surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** Flat neutral sides and back: they stand for what the photo never saw. */
  backing: THREE.Object3D | undefined;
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

/** Places the camera exactly, discarding any inertia still in the controls. */
function settle(scene: Scene, place: () => void) {
  scene.controls.enableDamping = false;
  scene.controls.update();
  place();
  scene.camera.updateProjectionMatrix();
  scene.controls.update();
  scene.controls.enableDamping = true;
  scene.render();
}

/** Hides the backing and draws both faces, so the surface can be looked through from below. */
function setSeeThrough(scene: Scene, on: boolean) {
  if (scene.backing) scene.backing.visible = !on;
  for (const mesh of [scene.surface, scene.overlay]) {
    if (!mesh) continue;
    mesh.material.side = on ? THREE.DoubleSide : THREE.FrontSide;
    mesh.material.needsUpdate = true;
  }
  scene.render();
}

function fitCamera(scene: Scene, view: ViewName = "tilt") {
  const box = new THREE.Box3().setFromObject(scene.root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const half = Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
  const distance = Math.max(size.y / 2 / half, size.x / 2 / half / scene.camera.aspect) * 1.15;
  const direction =
    view === "tilt"
      ? new THREE.Vector3(0, -0.35, 0.94)
      : new THREE.Vector3().fromArray(VIEWS[view].direction);
  settle(scene, () => {
    scene.camera.up.set(0, 1, 0);
    scene.camera.zoom = 1;
    scene.camera.position.copy(centre).addScaledVector(direction.normalize(), distance);
    scene.controls.target.copy(centre);
  });
}

function applyPose(scene: Scene, pose: CameraPose) {
  settle(scene, () => {
    scene.camera.up.fromArray(pose.up);
    scene.camera.position.fromArray(pose.position);
    scene.camera.zoom = pose.zoom;
    scene.controls.target.fromArray(pose.target);
  });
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
  autoSpin = false,
  tall = false,
  compact = false,
  defaultShowMask = false,
}: {
  model: Blob;
  mask?: Blob;
  initialView?: CameraView | null;
  /** Called after the user changes the camera or a display option. */
  onViewChange?: (view: CameraView) => void;
  link?: ViewerLink;
  name?: string;
  modelScale?: number;
  /** Start turning slowly; any touch of the model stops it. */
  autoSpin?: boolean;
  /** Use most of the window height. */
  tall?: boolean;
  /** Keeps only the everyday controls visible; the rest sit under "more options". */
  compact?: boolean;
  /** Whether the lesion boundary starts switched on (a saved view wins). */
  defaultShowMask?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [spin, setSpin] = useState(
    () => autoSpin && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // A view saved from underneath would otherwise reopen onto the grey backing.
  const [seeThrough, setThrough] = useState(
    () => Boolean(initialView && initialView.position[2] < initialView.target[2]),
  );
  const [view, setView] = useState<ViewName>();
  const [fullscreen, setFullscreen] = useState(false);
  const motion = useRef({ spin, seeThrough });
  const sceneRef = useRef<Scene | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [display, setDisplay] = useState<Display>({
    reliefWeight: initialView?.reliefWeight ?? 1,
    showMask: initialView?.showMask ?? defaultShowMask,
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
    const underLight = new THREE.DirectionalLight(0xffffff, 1.1);
    underLight.position.set(0.6, -0.4, -1);
    world.add(underLight);
    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.001, 100);
    camera.position.set(0, 0, 2);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.minDistance = 0.03;
    controls.maxDistance = 8;
    controls.zoomToCursor = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.autoRotateSpeed = 2;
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
    let animation = 0;
    let dragging = false;
    let previous = performance.now();
    const publish = () => {
      render();
      const scene = sceneRef.current;
      if (scene && !applyingRemote && userActive) {
        latest.current.link?.publish(latest.current.name, readPose(scene));
      }
    };
    controls.addEventListener("change", publish);
    controls.addEventListener("start", () => {
      dragging = true;
      userActive = true;
      motion.current.spin = false;
      setSpin(false);
      setView(undefined);
    });
    controls.addEventListener("end", () => {
      dragging = false;
      // Saved at release, in case the viewer closes while it is still gliding.
      report();
    });

    // Drives inertia and spinning. Nothing is redrawn while the camera is at rest.
    const tick = (now: number) => {
      animation = requestAnimationFrame(tick);
      controls.autoRotate = motion.current.spin;
      const moved = controls.update(Math.min((now - previous) / 1000, 0.1));
      previous = now;
      // The user's movement is over once the inertia has died away.
      const scene = sceneRef.current;
      if (userActive && !dragging && !moved && scene) {
        // Apply the last invisible bit of glide, so saved and linked poses match exactly.
        settle(scene, () => {});
        latest.current.link?.publish(latest.current.name, readPose(scene));
        userActive = false;
        report();
      }
    };
    animation = requestAnimationFrame(tick);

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
        const backing = root.getObjectByName("unobserved_backing");
        const scene: Scene = { renderer, camera, controls, root, surface, backing, overlay, render };
        sceneRef.current = scene;
        const { display: shown, initialView: saved } = latest.current;
        surface.morphTargetInfluences![0] = shown.reliefWeight;
        surface.material.wireframe = shown.wireframe;
        if (overlay) overlay.visible = shown.showMask;
        setSeeThrough(scene, motion.current.seeThrough);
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
      cancelAnimationFrame(animation);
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

  const turn = (on: boolean) => {
    motion.current.spin = on;
    setSpin(on);
    if (on) setView(undefined);
  };

  const lookThrough = (on: boolean) => {
    motion.current.seeThrough = on;
    setThrough(on);
    if (sceneRef.current) setSeeThrough(sceneRef.current, on);
  };

  const moveTo = (name: ViewName) => {
    const scene = sceneRef.current;
    if (!scene) return;
    turn(false);
    setView(name);
    lookThrough(name === "under");
    fitCamera(scene, name);
    report();
    latest.current.link?.publish(latest.current.name, readPose(scene));
  };

  const fit = (resetDisplay: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    turn(false);
    setView(undefined);
    if (resetDisplay) lookThrough(false);
    fitCamera(scene);
    if (resetDisplay) change({ reliefWeight: 1, showMask: defaultShowMask, wireframe: false });
    else report();
    latest.current.link?.publish(latest.current.name, readPose(scene));
  };

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frame.current?.requestFullscreen();
  };

  return (
    <div ref={frame} className={`${styles.viewer}${tall ? ` ${styles.tall}` : ""}`}>
      <div ref={host} className={styles.canvas} data-testid="lesion-viewer" data-state={state}>
        {seeThrough && (
          <p className={styles.notice}>
            Đang nhìn từ phía dưới: đây là mặt sau của bề mặt đã chụp (ảnh lật gương), không phải cấu trúc dưới da.
          </p>
        )}
        {state === "loading" && <Spin className={styles.overlayState} />}
        {state === "error" && (
          <Alert
            className={styles.overlayState}
            type="error"
            message="Không hiển thị được mô hình 3D (trình duyệt cần hỗ trợ WebGL)."
          />
        )}
      </div>
      <p className={styles.caption}>Bề mặt 2.5D ước tính từ ảnh, không phải bản quét y khoa. Kéo để xoay, cuộn để phóng.</p>
      <div className={styles.toolbar}>
        <Segmented<ViewName | "">
          size="small"
          aria-label="Góc nhìn"
          value={view ?? ""}
          onChange={(name) => name && moveTo(name)}
          options={Object.entries(VIEWS).map(([value, item]) => ({ value: value as ViewName, label: item.label }))}
        />
        <label className={styles.toggle}>
          <Switch size="small" checked={display.showMask} disabled={!mask} onChange={(showMask) => change({ showMask })} />
          Đường viền tổn thương
        </label>
        <Space size={6}>
          <Button size="small" icon={<Focus size={14} />} onClick={() => fit(false)}>
            Vừa khung
          </Button>
          <Button size="small" icon={<RotateCcw size={14} />} onClick={() => fit(true)}>
            Đặt lại
          </Button>
          {document.fullscreenEnabled && (
            <Button size="small" icon={fullscreen ? <Minimize size={14} /> : <Maximize size={14} />} onClick={toggleFullscreen}>
              {fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            </Button>
          )}
        </Space>
      </div>
      <details className={styles.more} open={!compact}>
        <summary>Tùy chọn hiển thị</summary>
        <div className={styles.toolbar}>
          <label className={styles.toggle}>
            <Switch size="small" checked={spin} onChange={turn} />
            Tự xoay
          </label>
          <label className={styles.toggle}>
            <Switch size="small" checked={seeThrough} onChange={lookThrough} />
            Làm trong suốt bề mặt
          </label>
          <label className={styles.toggle}>
            <Switch size="small" checked={display.wireframe} onChange={(wireframe) => change({ wireframe })} />
            Lưới bề mặt
          </label>
          <div className={styles.relief}>
            <Text type="secondary">Độ nổi (minh hoạ)</Text>
            <Slider
              min={0}
              max={2}
              step={0.1}
              value={display.reliefWeight}
              onChange={(reliefWeight) => change({ reliefWeight })}
              tooltip={{
                formatter: (value) => `${Math.round((value ?? 0) * 100)}%`,
                // Inside the viewer, so it stays visible in full screen.
                getPopupContainer: (node) => node.parentElement ?? document.body,
              }}
            />
          </div>
        </div>
      </details>
    </div>
  );
}
