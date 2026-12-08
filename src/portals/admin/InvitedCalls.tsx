import { Alert, Button, Space } from "antd";
import { Link } from "react-router-dom";
import { getInvitations } from "../../api/meetings";
import { usePolled } from "../../pages/visits/shared";

/** Running calls a doctor or nurse was invited into; nothing at all when there are none. */
export default function InvitedCalls() {
  const { data } = usePolled(getInvitations, 15_000);
  if (!data?.length) return null;
  return (
    <Space orientation="vertical" style={{ display: "flex", marginBottom: 16 }}>
      {data.map((invite) => (
        <Alert
          key={invite.meetingId}
          type="info"
          showIcon
          title={`${invite.hostName} mời bạn vào cuộc gọi khám của người bệnh ${invite.patientName}`}
          action={
            <Link to={`/app/appointments/${invite.appointmentId}/meeting`}>
              <Button type="primary">Vào phòng gọi</Button>
            </Link>
          }
        />
      ))}
    </Space>
  );
}
