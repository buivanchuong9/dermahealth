import { lazy, Suspense, useState } from "react";
import { Button, Card, Skeleton, Typography } from "antd";
import { Box } from "lucide-react";
import type { LesionObservation } from "../../../domain/skinProgress";

// three.js is only downloaded when someone opens the 3D section.
const Workspace = lazy(() =>
  import("./Lesion3dWorkspace").then((module) => ({ default: module.Lesion3dWorkspace })),
);

export function Lesion3dCard(props: {
  lesionId: string;
  observations: LesionObservation[];
  canWrite: boolean;
}) {
  // Open by itself once there are photos, so models are built without extra clicks.
  const [chosen, setOpen] = useState<boolean>();
  const open = chosen ?? props.observations.some((o) => o.imageAssets.some((a) => a.type === "ORIGINAL"));
  return (
    <Card
      title="Mô hình bề mặt 3D (nghiên cứu)"
      extra={
        <Button type={open ? "default" : "primary"} icon={<Box size={14} />} onClick={() => setOpen(!open)}>
          {open ? "Thu gọn" : "Mở trình xem 3D"}
        </Button>
      }
    >
      {open ? (
        <Suspense fallback={<Skeleton active />}>
          <Workspace key={props.lesionId} {...props} />
        </Suspense>
      ) : (
        <Typography.Text type="secondary">
          Phân đoạn tổn thương, xoay và phóng bề mặt 3D, so sánh giữa hai lần khám.
        </Typography.Text>
      )}
    </Card>
  );
}
