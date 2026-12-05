import { Button, Card, Tag, Typography } from "antd";
import { Check, Clock3, MapPin, RotateCcw, Users } from "lucide-react";
import type { QueueTicket } from "../../domain/core/entities";

const { Text } = Typography;

export function QueueResult({
  ticket,
  onReset,
}: {
  ticket: QueueTicket;
  onReset?: () => void;
}) {
  return (
    <div style={{ width: "100%", maxWidth: 620, margin: "0 auto" }}>
      <Card
        styles={{ body: { padding: 0, overflow: "hidden", borderRadius: 16 } }}
        style={{ borderRadius: 16, boxShadow: "0 18px 48px rgba(14,55,86,.14)" }}
      >
        <div style={{ padding: "18px 20px", color: "#fff", background: "linear-gradient(135deg,#0d4770 0%,#1769aa 58%,#148a91 100%)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span style={{ width: 30, height: 30, display: "grid", placeItems: "center", borderRadius: "50%", background: "rgba(255,255,255,.18)" }}><Check size={18} /></span>
            <div>
              <Text strong style={{ display: "block", color: "#fff", fontSize: 16 }}>Check-in thành công</Text>
              <Text style={{ color: "rgba(255,255,255,.78)", fontSize: 12.5 }}>Giữ màn hình này để theo dõi lượt khám</Text>
            </div>
            <Tag style={{ marginLeft: "auto", color: "#fff", borderColor: "rgba(255,255,255,.35)", background: "rgba(255,255,255,.12)" }}>ĐANG CHỜ</Tag>
          </div>
          <div style={{ textAlign: "center", padding: "24px 0 18px" }}>
            <Text style={{ color: "rgba(255,255,255,.72)", fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase" }}>Số thứ tự của bạn</Text>
            <div style={{ color: "#fff", fontSize: "clamp(64px, 17vw, 104px)", fontWeight: 800, lineHeight: 1, letterSpacing: "-.04em", marginTop: 8 }}>{ticket.number}</div>
          </div>
        </div>

        <div style={{ padding: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
            <div style={{ padding: 13, borderRadius: 11, background: "#f4f8fb", border: "1px solid #e0e9f0" }}>
              <Users size={17} color="#1769aa" />
              <Text type="secondary" style={{ display: "block", fontSize: 11.5, marginTop: 7 }}>Người phía trước</Text>
              <Text strong style={{ fontSize: 22 }}>{ticket.peopleAhead}</Text>
            </div>
            <div style={{ padding: 13, borderRadius: 11, background: "#f4f8fb", border: "1px solid #e0e9f0" }}>
              <Clock3 size={17} color="#1769aa" />
              <Text type="secondary" style={{ display: "block", fontSize: 11.5, marginTop: 7 }}>Chờ dự kiến</Text>
              <Text strong style={{ fontSize: 22 }}>{ticket.estimatedWaitMinutes} <span style={{ fontSize: 13, fontWeight: 500 }}>phút</span></Text>
            </div>
          </div>

          <div style={{ display: "flex", gap: 11, alignItems: "flex-start", padding: "15px 2px 12px" }}>
            <MapPin size={19} color="#148a91" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <Text strong style={{ display: "block" }}>{ticket.department}</Text>
              <Text type="secondary">{ticket.waitingArea} · {ticket.room ?? "Phòng sẽ được thông báo"}</Text>
            </div>
          </div>

          {ticket.preparationInstructions.length > 0 && (
            <div style={{ padding: "11px 13px", borderRadius: 10, background: "#fff8e8", border: "1px solid #f2d791" }}>
              <Text strong style={{ fontSize: 12.5 }}>Trong lúc chờ</Text>
              {ticket.preparationInstructions.map((item) => (
                <Text key={item} style={{ display: "block", marginTop: 4, fontSize: 12.5 }}>• {item}</Text>
              ))}
            </div>
          )}

          <Text type="secondary" style={{ display: "block", textAlign: "center", fontSize: 11.5, marginTop: 14 }}>
            Theo dõi màn hình gọi số và loa thông báo. Không cần lấy thêm số giấy.
          </Text>
        </div>
      </Card>
      {onReset && (
        <Button block size="large" icon={<RotateCcw size={15} />} onClick={onReset} style={{ marginTop: 14 }}>
          Tiếp nhận bệnh nhân khác
        </Button>
      )}
    </div>
  );
}
