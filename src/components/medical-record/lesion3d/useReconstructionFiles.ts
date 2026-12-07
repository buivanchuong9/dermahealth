import { useEffect, useState } from "react";
import { fetchReconstructionFile } from "../../../api/lesionReconstruction";

interface Files {
  model: Blob;
  mask: Blob;
  photoUrl: string;
}

/** Model, accepted mask and source photo of one finished reconstruction. */
export function useReconstructionFiles(reconstructionId: string | undefined) {
  const [result, setResult] = useState<{ id: string; files?: Files; error?: string }>();

  useEffect(() => {
    if (!reconstructionId) return;
    const controller = new AbortController();
    let photoUrl: string | undefined;
    Promise.all(
      (["model", "mask", "photo"] as const).map((kind) =>
        fetchReconstructionFile(reconstructionId, kind, controller.signal),
      ),
    )
      .then(([model, mask, photo]) => {
        if (controller.signal.aborted) return;
        photoUrl = URL.createObjectURL(photo);
        setResult({ id: reconstructionId, files: { model, mask, photoUrl } });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          id: reconstructionId,
          error: cause instanceof Error ? cause.message : "Không tải được mô hình.",
        });
      });
    return () => {
      controller.abort();
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [reconstructionId]);

  const current = result?.id === reconstructionId ? result : undefined;
  return { files: current?.files, error: current?.error };
}
