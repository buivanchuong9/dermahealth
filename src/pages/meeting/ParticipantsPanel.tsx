import { useState } from "react";
import { Alert, Button, Card, Popconfirm, Select, Space, Tag, Typography } from "antd";
import { getCandidates, inviteParticipant, removeParticipant, type Candidate } from "../../api/meetings";
import { inviteBlock, ROLE_TEXT, rosterRows, type MeetingContext } from "../../features/meeting/logic";
import { errorText } from "../visits/shared";

const { Text } = Typography;

const STAFF_ROLE_TEXT = { doctor: "Bác sĩ", nurse: "Điều dưỡng" } as const;

/** Who is in the call; the host can also invite colleagues and take them out again. */
export default function ParticipantsPanel({
  context,
  meetingId,
  own,
  remotes,
  onChanged,
}: {
  context: MeetingContext;
  meetingId: string;
  own: string;
  remotes: string[];
  onChanged: () => unknown;
}) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [chosen, setChosen] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const isHost = context.role === "host";
  const blocked = inviteBlock(context);
  const rows = rosterRows(context.participants, own, remotes);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
    } catch (reason) {
      setFailure(errorText(reason));
    } finally {
      setBusy(false);
      void onChanged();
    }
  };

  return (
    <Card size="small" title={`Người tham gia (${rows.length}/${context.maxParticipants})`}>
      <ul className="meeting-roster" aria-label="Người tham gia">
        {rows.map((row) => (
          <li key={row.identity}>
            <span>
              {row.displayName}
              {row.isSelf && " (bạn)"} <Text type="secondary">· {ROLE_TEXT[row.role]}</Text>
            </span>
            <Space>
              <Tag color={row.present ? "success" : "default"}>
                {row.present ? "Trong cuộc gọi" : "Chưa vào"}
              </Tag>
              {isHost && row.role === "clinician" && (
                <Popconfirm
                  title={`Mời ${row.displayName} ra khỏi cuộc gọi?`}
                  description="Những người còn lại sẽ kết nối lại trong vài giây."
                  okText="Mời ra"
                  cancelText="Quay lại"
                  onConfirm={() => run(() => removeParticipant(meetingId, row.identity))}
                >
                  <Button size="small" danger aria-label={`Mời ${row.displayName} ra`}>
                    Mời ra
                  </Button>
                </Popconfirm>
              )}
            </Space>
          </li>
        ))}
      </ul>

      {failure && <Alert type="error" showIcon title={failure} />}
      {isHost &&
        (blocked ? (
          <Alert type="info" showIcon title={blocked} />
        ) : (
          <Space.Compact className="meeting-invite">
            <Select
              aria-label="Chọn người để mời"
              placeholder="Mời bác sĩ hoặc điều dưỡng đang chăm sóc người bệnh"
              notFoundContent="Không có ai đủ điều kiện để mời"
              showSearch={{ optionFilterProp: "label" }}
              value={chosen}
              onChange={setChosen}
              onOpenChange={(open) => {
                if (open) void run(async () => setCandidates(await getCandidates(meetingId)));
              }}
              options={candidates.map((c) => ({
                value: c.userId,
                label: c.staffRole ? `${c.displayName} · ${STAFF_ROLE_TEXT[c.staffRole]}` : c.displayName,
              }))}
            />
            <Button
              type="primary"
              disabled={!chosen}
              loading={busy}
              onClick={() =>
                void run(async () => {
                  await inviteParticipant(meetingId, chosen!);
                  setChosen(undefined);
                })
              }
            >
              Mời
            </Button>
          </Space.Compact>
        ))}
    </Card>
  );
}
