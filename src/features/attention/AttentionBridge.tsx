import { useEffect, useSyncExternalStore } from "react";
import { askOnFirstTouch } from "./systemNotify";
import { attention, CALL_SOURCE } from "./store";
import { baseTitle, titleWith } from "./counts";
import { setSteadyInterval } from "./timers";

const ICON = "/logo-mark.png?v=3";

/** Redraws the site icon with the red count, like a mobile app's badge. */
function badgedIcon(count: number): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const size = 64;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const draw = canvas.getContext("2d");
      if (!draw) return resolve(null);
      draw.drawImage(image, 0, 0, size, size);
      draw.fillStyle = "#e5484d";
      draw.beginPath();
      draw.arc(46, 18, 18, 0, Math.PI * 2);
      draw.fill();
      draw.fillStyle = "#fff";
      draw.font = "bold 24px system-ui, sans-serif";
      draw.textAlign = "center";
      draw.textBaseline = "middle";
      draw.fillText(count > 9 ? "9+" : String(count), 46, 19);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => resolve(null);
    image.src = ICON;
  });
}

function setIcon(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Shows what is waiting in the tab title and the tab icon, the way a chat site does, so
 * someone with the tab pinned in the background sees that there is something. A ringing
 * call also blinks the title. Renders nothing.
 */
export default function AttentionBridge() {
  const total = useSyncExternalStore(attention.subscribe, attention.total);
  const ringing = useSyncExternalStore(attention.subscribe, () => attention.get(CALL_SOURCE) > 0);

  useEffect(() => {
    document.title = titleWith(document.title, total, false);
    let cancelled = false;
    if (total > 0) {
      void badgedIcon(total).then((href) => {
        if (!cancelled && href) setIcon(href);
      });
    } else {
      setIcon(ICON);
    }
    return () => {
      cancelled = true;
    };
  }, [total]);

  useEffect(() => {
    if (!ringing) return;
    let flash = false;
    const stop = setSteadyInterval(() => {
      flash = !flash;
      document.title = titleWith(baseTitle(document.title), attention.total(), flash);
    }, 1_000);
    return () => {
      stop();
      document.title = titleWith(document.title, attention.total(), false);
    };
  }, [ringing]);

  useEffect(() => askOnFirstTouch(), []);
  useEffect(
    () => () => {
      // Leaving the app (sign-out): nothing is waiting for the next person.
      document.title = baseTitle(document.title);
      setIcon(ICON);
    },
    [],
  );
  return null;
}
