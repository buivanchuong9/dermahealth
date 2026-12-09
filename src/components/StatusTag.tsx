import { Tag } from "antd";
import { statusMeta } from "../domain/statusLabels";

/** A status as a Vietnamese tag; a code with no description shows nothing, not the raw code. */
export default function StatusTag({ status }: { status: string | null | undefined }) {
  const meta = statusMeta(status);
  return meta ? <Tag color={meta.color}>{meta.label}</Tag> : null;
}
