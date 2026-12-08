import { Button, Card, Col, Divider, Form, Input, Modal, Progress, Row, Select, Slider, Tag, Typography } from "antd";
import type { AiPlanState, ProfileBasics } from "./useAiPlan";

const { Title, Text } = Typography;

const formatMoney = (amount: number) => new Intl.NumberFormat("vi-VN").format(amount);

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

const scrollToPlans = () =>
  document.getElementById("service-plans")?.scrollIntoView({ behavior: "smooth", block: "start" });

/** Gói hiện tại và mua thêm lượt. */
export function AiPlanCards({ ai }: { ai: AiPlanState }) {
  const { entitlement: aiEntitlement, pendingPlanChange, selectedCredits } = ai;
  if (!aiEntitlement) return null;
  const currentPlan = aiEntitlement.plan;
  const isUnlimitedPlan = aiEntitlement.includedQuota === null;
  const usagePercent = aiEntitlement.usagePercent;
  const purchaseTotal = selectedCredits * aiEntitlement.purchaseUnitPriceVnd;

  return (
    <>
      {/* GÓI HIỆN TẠI */}
      <Card
        bordered={false}
        style={{ borderRadius: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', marginBottom: 24, background: '#f8fafc', border: '1px solid #e2e8f0' }}
        bodyStyle={{ padding: 24 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
           <Text style={{ fontSize: 15, fontWeight: 600, color: '#0f172a', textTransform: 'uppercase' }}>
             {isUnlimitedPlan ? "Gói Max" : "Gói hiện tại"}
           </Text>
           <Tag style={{ backgroundColor: '#0f172a', color: '#ffffff', fontWeight: 700, borderRadius: 20, padding: '4px 12px', margin: 0, border: 'none' }}>{currentPlan.name}</Tag>
        </div>
        {isUnlimitedPlan ? (
          <div style={{ marginBottom: 24 }}>
            <Text strong style={{ display: 'block', color: '#166534', fontSize: 15, marginBottom: 6 }}>
              Không giới hạn lượt phân tích
            </Text>
            <Text type="secondary" style={{ fontSize: 13 }}>
              Hệ thống vẫn ghi nhận số lượt sử dụng để thống kê nhưng không áp dụng giới hạn hàng tháng.
            </Text>
          </div>
        ) : (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text strong style={{ color: '#1f2937' }}>Phân tích hình ảnh</Text>
              <Text type="secondary" style={{ fontSize: 13 }}>
                {`Còn ${aiEntitlement.remainingCredits ?? 0} lượt · ${aiEntitlement.includedUsed}/${aiEntitlement.includedQuota} lượt trong gói`}
              </Text>
            </div>
            <Progress percent={usagePercent} showInfo={false} strokeColor="#0ea5e9" trailColor="#e2e8f0" style={{ marginBottom: 0 }} />
            {aiEntitlement.extraCreditBalance > 0 && (
              <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 8 }}>
                Còn thêm {aiEntitlement.extraCreditBalance} lượt đã mua
              </Text>
            )}
            {aiEntitlement.periodEnd && (
              <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 8 }}>
                Làm mới vào {formatDateTime(aiEntitlement.periodEnd)}
              </Text>
            )}
          </div>
        )}
        <Button
          block
          size="large"
          style={{ borderRadius: 8, fontWeight: 600, color: '#0f172a', borderColor: '#cbd5e1', backgroundColor: '#fff' }}
          onClick={scrollToPlans}
        >
          Đổi gói
        </Button>
        {!isUnlimitedPlan && !pendingPlanChange && aiEntitlement.availablePlans.some((plan) => plan.code === "max") && (
          <Button
            block
            type="link"
            loading={ai.busy}
            style={{ marginTop: 8, fontWeight: 600 }}
            onClick={() => ai.setSelectedPlan(aiEntitlement.availablePlans.find((plan) => plan.code === "max"))}
          >
            Yêu cầu chuyển sang Max
          </Button>
        )}
        {pendingPlanChange && (
          <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a' }}>
            <Text style={{ display: 'block', fontSize: 12.5, color: '#92400e' }}>
              Đang chờ duyệt: đổi sang gói "{pendingPlanChange.planCode}".
            </Text>
            {ai.canDecide && (
              <Button
                type="link"
                danger
                size="small"
                loading={ai.busy}
                style={{ padding: 0, height: 'auto', fontWeight: 600 }}
                onClick={ai.confirmCancelPlanChange}
              >
                Hủy yêu cầu này
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* MUA THÊM LƯỢT AI - ẩn hoàn toàn với gói không giới hạn */}
      {!isUnlimitedPlan && (
      <Card
        bordered={false}
        style={{ borderRadius: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.04)', marginBottom: 24, border: '1px solid #e2e8f0' }}
        bodyStyle={{ padding: 24 }}
      >
        <div style={{ marginBottom: 16 }}>
          <Text style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', textTransform: 'uppercase', letterSpacing: 0.3 }}>
            Mua thêm lượt phân tích da bằng AI
          </Text>
          <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>
            Chọn số lượt — gói hiện tại không thay đổi
          </Text>
        </div>

        <div style={{ padding: '4px 4px 22px' }}>
          <Slider
            min={aiEntitlement.purchaseMinCredits}
            max={aiEntitlement.purchaseMaxCredits}
            step={1}
            value={selectedCredits}
            onChange={ai.setSelectedCredits}
            tooltip={{ formatter: (value) => `${value ?? selectedCredits} lượt` }}
            marks={{
              [aiEntitlement.purchaseMinCredits]: {
                label: `${aiEntitlement.purchaseMinCredits} lượt`,
              },
              [Math.round(
                (aiEntitlement.purchaseMinCredits +
                  aiEntitlement.purchaseMaxCredits) /
                  2,
              )]: {
                label: `${Math.round(
                  (aiEntitlement.purchaseMinCredits +
                    aiEntitlement.purchaseMaxCredits) /
                    2,
                )} lượt`,
              },
              [aiEntitlement.purchaseMaxCredits]: {
                label: `${aiEntitlement.purchaseMaxCredits} lượt`,
              },
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'linear-gradient(135deg, #f0f9ff 0%, #eff6ff 100%)',
            borderRadius: 10,
            padding: '12px 16px',
            marginBottom: 14,
            border: '1px solid #bae6fd',
          }}
        >
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>Bạn chọn</Text>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#0f172a' }}>
              {selectedCredits} lượt
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>Thanh toán</Text>
            <div style={{ fontWeight: 800, fontSize: 20, color: '#0ea5e9' }}>
              {formatMoney(purchaseTotal)}
              <span style={{ fontSize: 13, fontWeight: 500 }}>đ</span>
            </div>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {formatMoney(aiEntitlement.purchaseUnitPriceVnd)}đ/lượt
            </Text>
          </div>
        </div>

        <Button
          type="primary"
          block
          size="large"
          style={{ borderRadius: 8, fontWeight: 600, background: 'linear-gradient(135deg, #0ea5e9, #6366f1)', border: 'none' }}
          onClick={() => ai.setPurchaseOpen(true)}
        >
          {`Mua ${selectedCredits} lượt`}
        </Button>
        {aiEntitlement.pendingRequests.some(
          (request) => request.type === "credit_purchase",
        ) && (
          <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 10, textAlign: 'center' }}>
            Đang có yêu cầu mua lượt chờ xác nhận.
          </Text>
        )}
      </Card>
      )}
    </>
  );
}

/** Bảng các gói và các hộp thoại xác nhận. Đặt một lần trên mỗi màn dùng gói AI. */
export function AiPlanCatalog({ ai }: { ai: AiPlanState }) {
  const [form] = Form.useForm<ProfileBasics>();
  const { entitlement: aiEntitlement, selectedPlan, selectedCredits } = ai;
  if (!aiEntitlement) return null;
  const currentPlan = aiEntitlement.plan;
  const purchaseTotal = selectedCredits * aiEntitlement.purchaseUnitPriceVnd;

  return (
    <>
      {/* CÁC GÓI DỊCH VỤ */}
      {(
      <section id="service-plans" style={{ marginTop: 32, scrollMarginTop: 88 }}>
        <div style={{ marginBottom: 20 }}>
          <Title level={3} style={{ margin: 0, color: '#111827', fontWeight: 700 }}>
            Nâng cấp gói dịch vụ
          </Title>
          <Text type="secondary">
            So sánh quyền lợi và chọn gói phù hợp với nhu cầu theo dõi sức khỏe.
          </Text>
        </div>

        <Row gutter={[20, 20]}>
          {aiEntitlement.availablePlans.map((plan) => {
            const isCurrent = plan.code === currentPlan.code;
            const isRecommended = plan.code === "plus";
            return (
              <Col xs={24} sm={12} xl={6} key={plan.code}>
                <Card
                  bordered={false}
                  style={{
                    height: '100%',
                    borderRadius: 16,
                    border: isRecommended ? '2px solid #0ea5e9' : '1px solid #e2e8f0',
                    boxShadow: isRecommended
                      ? '0 10px 28px rgba(14, 165, 233, 0.14)'
                      : '0 4px 18px rgba(15, 23, 42, 0.05)',
                  }}
                  bodyStyle={{
                    padding: 22,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div style={{ minHeight: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text strong style={{ fontSize: 18, color: '#111827' }}>{plan.name}</Text>
                    {isRecommended && (
                      <Tag color="orange" style={{ margin: 0, borderRadius: 10 }}>Khuyên dùng</Tag>
                    )}
                  </div>

                  <div style={{ margin: '12px 0 10px' }}>
                    <Text style={{ color: '#0ea5e9', fontSize: 28, fontWeight: 800 }}>
                      {plan.annualPriceVnd === 0 ? "Miễn phí" : `${formatMoney(plan.annualPriceVnd)}đ`}
                    </Text>
                    {plan.annualPriceVnd > 0 && <Text type="secondary" style={{ fontSize: 13 }}>/năm</Text>}
                  </div>

                  <Text type="secondary" style={{ minHeight: 44, fontSize: 13 }}>
                    {plan.description}
                  </Text>

                  <Divider style={{ margin: '16px 0' }} />

                  <ul style={{ flex: 1, margin: '0 0 20px', paddingLeft: 18, color: '#4b5563', fontSize: 13 }}>
                    {plan.features.map((feature) => (
                      <li key={feature} style={{ marginBottom: 8 }}>{feature}</li>
                    ))}
                  </ul>

                  <Button
                    type={isRecommended ? "primary" : "default"}
                    block
                    size="large"
                    disabled={isCurrent}
                    style={{
                      borderRadius: 8,
                      fontWeight: 600,
                      ...(isRecommended ? { background: '#0ea5e9' } : {}),
                    }}
                    onClick={() => ai.setSelectedPlan(plan)}
                  >
                    {isCurrent ? "Đang sử dụng" : "Đăng ký ngay"}
                  </Button>
                </Card>
              </Col>
            );
          })}
        </Row>
      </section>
      )}

      {/* MODAL XÁC NHẬN NÂNG CẤP */}
      <Modal
        title={<span style={{ fontSize: 18, fontWeight: 700, color: '#111827' }}>Xác nhận nâng cấp gói</span>}
        open={Boolean(selectedPlan)}
        onCancel={() => ai.setSelectedPlan(undefined)}
        onOk={() => selectedPlan && void ai.requestPlan(selectedPlan)}
        okText="Gửi yêu cầu nâng cấp"
        cancelText="Để sau"
        confirmLoading={ai.busy}
        centered
        width={520}
      >
        {selectedPlan && (
          <div style={{ paddingTop: 8 }}>
            <div style={{ padding: 18, borderRadius: 12, background: '#f0f9ff', border: '1px solid #bae6fd' }}>
              <Text strong style={{ display: 'block', fontSize: 18, color: '#0f172a' }}>
                Gói {selectedPlan.name}
              </Text>
              <Title level={3} style={{ margin: '8px 0 4px', color: '#0ea5e9' }}>
                {selectedPlan.annualPriceVnd === 0
                  ? "Miễn phí"
                  : `${formatMoney(selectedPlan.annualPriceVnd)}đ`}
                {selectedPlan.annualPriceVnd > 0 && (
                  <Text type="secondary" style={{ fontSize: 13, fontWeight: 400 }}>/năm</Text>
                )}
              </Title>
              <Text type="secondary">
                Hạn mức {selectedPlan.monthlyIncludedCredits === null
                  ? "không giới hạn"
                  : selectedPlan.monthlyIncludedCredits} lượt phân tích AI mỗi tháng.
              </Text>
            </div>
            <Text type="secondary" style={{ display: 'block', marginTop: 16 }}>
              Yêu cầu sẽ được chuyển tới bộ phận thanh toán. Gói chỉ được kích hoạt sau khi giao dịch được xác nhận.
            </Text>
          </div>
        )}
      </Modal>

      {/* MODAL XÁC NHẬN MUA LƯỢT AI */}
      <Modal
        title={<span style={{ fontSize: 18, fontWeight: 700, color: '#111827' }}>Xác nhận mua lượt phân tích AI</span>}
        open={ai.purchaseOpen}
        onCancel={() => ai.setPurchaseOpen(false)}
        onOk={() => void ai.requestCredits()}
        okText="Gửi yêu cầu mua"
        cancelText="Để sau"
        confirmLoading={ai.busy}
        centered
        width={480}
      >
        <div style={{ paddingTop: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            <div style={{ padding: 16, borderRadius: 10, background: '#f0f9ff', border: '1px solid #bae6fd' }}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Số lượt
              </Text>
              <Text strong style={{ fontSize: 20, color: '#0f172a' }}>
                {selectedCredits} lượt
              </Text>
            </div>
            <div style={{ padding: 16, borderRadius: 10, background: '#faf5ff', border: '1px solid #e9d5ff' }}>
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Thanh toán
              </Text>
              <Text strong style={{ fontSize: 20, color: '#6366f1' }}>
                {formatMoney(purchaseTotal)}đ
              </Text>
            </div>
          </div>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Lượt phân tích AI sẽ được cộng sau khi giao dịch xác nhận. Gói dịch vụ hiện tại của bạn không thay đổi.
          </Text>
        </div>
      </Modal>

      <Modal
        title="Bổ sung thông tin để mua gói"
        open={ai.profileNeeded}
        onCancel={ai.closeProfile}
        onOk={() => form.submit()}
        okText="Lưu và gửi yêu cầu"
        cancelText="Để sau"
        confirmLoading={ai.busy}
        centered
        width={420}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          initialValues={{ phone: ai.me?.phone ?? "" }}
          onFinish={(values) => void ai.createProfile(values)}
        >
          <Form.Item name="dob" label="Ngày sinh" rules={[{ required: true, message: "Vui lòng nhập ngày sinh" }]}>
            <Input type="date" />
          </Form.Item>
          <Form.Item name="gender" label="Giới tính" rules={[{ required: true, message: "Vui lòng chọn giới tính" }]}>
            <Select options={[{ value: "male", label: "Nam" }, { value: "female", label: "Nữ" }, { value: "other", label: "Khác" }]} />
          </Form.Item>
          <Form.Item name="phone" label="Điện thoại" rules={[{ required: true, message: "Vui lòng nhập số điện thoại" }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
