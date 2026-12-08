import { useState } from "react";
import { App, Button, Card, Descriptions, Input, InputNumber, Popconfirm, Space, Typography } from "antd";
import { getAiAccountQuota, grantAiCredits, type AiAccountQuota } from "../api/aiEntitlement";

/** Cấp thêm lượt phân tích AI trong tháng cho một tài khoản, không qua mua. */
export default function AiCreditGrantPanel() {
  const { message } = App.useApp();
  const [email, setEmail] = useState("");
  const [credits, setCredits] = useState<number | null>(10);
  const [account, setAccount] = useState<AiAccountQuota>();
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<AiAccountQuota>, done?: string) => {
    setBusy(true);
    try {
      setAccount(await action());
      if (done) void message.success(done);
    } catch (cause) {
      void message.error(cause instanceof Error ? cause.message : "Không thực hiện được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Cấp thêm lượt phân tích AI">
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Typography.Text type="secondary">
          Lượt cấp thêm chỉ dùng trong tháng hiện tại, không cộng dồn sang tháng sau. Mỗi lần cấp đều được ghi nhật ký.
        </Typography.Text>
        <Input.Search
          type="email"
          placeholder="Email tài khoản cần cấp"
          enterButton="Tra cứu"
          loading={busy}
          style={{ maxWidth: 460 }}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setAccount(undefined);
          }}
          onSearch={(value) => value.trim() && void run(() => getAiAccountQuota(value.trim()))}
        />
        {account && (
          <>
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                { key: "name", label: "Tài khoản", children: `${account.displayName} (${account.email})` },
                { key: "quota", label: "Lượt theo gói mỗi tháng", children: account.monthlyQuota ?? "Không giới hạn" },
                { key: "granted", label: "Đã cấp thêm trong tháng", children: account.granted },
                { key: "used", label: "Đã dùng trong tháng", children: account.used },
                { key: "remaining", label: "Còn lại", children: <strong>{account.remaining ?? "Không giới hạn"}</strong> },
              ]}
            />
            {account.monthlyQuota !== null && (
              <Space wrap>
                <InputNumber min={1} max={1000} precision={0} value={credits} onChange={setCredits} addonAfter="lượt" />
                <Popconfirm
                  title={`Cấp thêm ${credits} lượt cho ${account.email}?`}
                  okText="Cấp"
                  cancelText="Huỷ"
                  disabled={!credits}
                  onConfirm={() => run(() => grantAiCredits(account.email, credits!), `Đã cấp thêm ${credits} lượt.`)}
                >
                  <Button type="primary" disabled={!credits} loading={busy}>Cấp thêm lượt</Button>
                </Popconfirm>
              </Space>
            )}
          </>
        )}
      </Space>
    </Card>
  );
}
