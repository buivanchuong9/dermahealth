// Cửa hàng sản phẩm của phòng khám: xem sản phẩm, giỏ hàng, đặt mua và theo dõi đơn của mình.
// API: src/api/store.ts. Hợp đồng cho backend: docs/nha-thuoc-api.md, mục 4b.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, App, Badge, Button, Drawer, Form, Image, Input, Radio, Spin, Tabs, Tag, Typography } from "antd";
import { ImageOff, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { runOrderAction, type Fulfillment, type ProductOrder } from "../../api/pharmacy";
import { createStoreOrder, listMyStoreOrders, listStoreProducts, type StoreProduct } from "../../api/store";
import { ProfessionalEmpty } from "../../components/feedback/ProfessionalEmpty";
import { useAppState } from "../../state/useAppState";
import { FULFILLMENT, formatPrice, ORDER_STATUS } from "../pharmacy/meta";
import { errorText, formatDateTime, usePolled } from "../visits/shared";
import { MAX_QUANTITY, useCart } from "./useCart";
import "./Store.css";

interface CheckoutValues {
  fulfillment: Fulfillment;
  phone: string;
  address?: string;
  note?: string;
}

type TabKey = "shop" | "orders";

export default function Store() {
  const [tab, setTab] = useState<TabKey>("shop");
  const [cartOpen, setCartOpen] = useState(false);
  const { data: products, error, loading, reload } = usePolled(listStoreProducts, 120_000);
  const { cart, setQuantity, keepOnly, clear } = useCart();

  // Sản phẩm đã ngừng bán thì tự rời khỏi giỏ.
  useEffect(() => {
    if (products) keepOnly(products.map((item) => item.id));
  }, [products, keepOnly]);

  const lines = useMemo(
    () =>
      (products ?? [])
        .filter((item) => cart[item.id])
        .map((item) => ({ product: item, quantity: cart[item.id] })),
    [products, cart],
  );
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="st">
      <header className="st-head">
        <Typography.Title level={3} className="st-title">Cửa hàng</Typography.Title>
        <Badge count={count} offset={[-6, 6]} color="#c83e4d">
          <Button size="large" icon={<ShoppingBag size={18} />} onClick={() => setCartOpen(true)}>
            Giỏ hàng
          </Button>
        </Badge>
      </header>

      <Tabs
        activeKey={tab}
        onChange={(key) => setTab(key as TabKey)}
        items={[
          { key: "shop", label: "Sản phẩm" },
          { key: "orders", label: "Đơn của tôi" },
        ]}
      />

      {tab === "shop" && (
        <Shop products={products} loading={loading} error={error} cart={cart} setQuantity={setQuantity} onRetry={() => void reload()} />
      )}
      {tab === "orders" && <Orders onShop={() => setTab("shop")} />}

      <CartDrawer
        open={cartOpen}
        lines={lines}
        setQuantity={setQuantity}
        onClose={() => setCartOpen(false)}
        onOrdered={() => {
          clear();
          setCartOpen(false);
          setTab("orders");
        }}
        onFailed={() => void reload()}
      />
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  return (
    <div className="st-stepper">
      <Button aria-label="Giảm số lượng" icon={<Minus size={16} />} onClick={() => onChange(value - 1)} />
      <span aria-live="polite">{value}</span>
      <Button aria-label="Tăng số lượng" icon={<Plus size={16} />} disabled={value >= MAX_QUANTITY} onClick={() => onChange(value + 1)} />
    </div>
  );
}

function Shop({
  products,
  loading,
  error,
  cart,
  setQuantity,
  onRetry,
}: {
  products?: StoreProduct[];
  loading: boolean;
  error?: string;
  cart: Record<string, number>;
  setQuantity: (id: string, quantity: number) => void;
  onRetry: () => void;
}) {
  if (loading) return <Spin />;
  if (!products) {
    return (
      <Alert
        type="warning"
        showIcon
        message="Chưa tải được danh sách sản phẩm"
        description={error}
        action={<Button onClick={onRetry}>Thử lại</Button>}
      />
    );
  }
  if (!products.length) {
    return (
      <ProfessionalEmpty
        title="Cửa hàng chưa có sản phẩm"
        description="Phòng khám sẽ cập nhật sản phẩm sớm. Bạn quay lại sau nhé."
        onRefresh={onRetry}
      />
    );
  }
  return (
    <div className="st-grid">
      {products.map((product) => {
        const quantity = cart[product.id] ?? 0;
        return (
          <article key={product.id} className={`st-card${product.available ? "" : " is-soldout"}`}>
            <div className="st-photo">
              {product.imageUrl ? (
                <Image src={product.imageUrl} alt={product.name} preview={{ mask: "Xem ảnh" }} />
              ) : (
                <span className="st-noimage"><ImageOff size={40} /></span>
              )}
              {!product.available && <span className="st-soldout">Tạm hết hàng</span>}
            </div>
            <div className="st-body">
              <h3>{product.name}</h3>
              <p className="st-price">{formatPrice(product.price)} <small>/ {product.unit}</small></p>
              {product.uses && <p className="st-text">{product.uses}</p>}
              {product.usage && <p className="st-text st-muted"><b>Cách dùng:</b> {product.usage}</p>}
            </div>
            <div className="st-buy">
              {!product.available ? (
                <Button size="large" block disabled>Tạm hết hàng</Button>
              ) : quantity === 0 ? (
                <Button size="large" type="primary" block icon={<ShoppingBag size={18} />} onClick={() => setQuantity(product.id, 1)}>
                  Thêm vào giỏ
                </Button>
              ) : (
                <>
                  <Stepper value={quantity} onChange={(next) => setQuantity(product.id, next)} />
                  <Button type="text" danger icon={<Trash2 size={16} />} onClick={() => setQuantity(product.id, 0)}>Bỏ</Button>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function CartDrawer({
  open,
  lines,
  setQuantity,
  onClose,
  onOrdered,
  onFailed,
}: {
  open: boolean;
  lines: Array<{ product: StoreProduct; quantity: number }>;
  setQuantity: (id: string, quantity: number) => void;
  onClose: () => void;
  onOrdered: () => void;
  onFailed: () => void;
}) {
  const { message } = App.useApp();
  const { currentPatient } = useAppState();
  const [form] = Form.useForm<CheckoutValues>();
  const fulfillment = Form.useWatch("fulfillment", form);
  const [busy, setBusy] = useState(false);

  // Mỗi lần mở giỏ, điền sẵn thông tin liên hệ từ hồ sơ.
  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      fulfillment: form.getFieldValue("fulfillment") ?? "pickup",
      phone: form.getFieldValue("phone") ?? currentPatient?.profile?.phone ?? "",
      address: form.getFieldValue("address") ?? currentPatient?.profile?.address ?? "",
    });
  }, [open, form, currentPatient]);

  const total = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const soldOut = lines.filter((line) => !line.product.available);

  const submit = async (values: CheckoutValues) => {
    if (!lines.length || soldOut.length || busy) return;
    setBusy(true);
    try {
      await createStoreOrder({
        items: lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
        fulfillment: values.fulfillment,
        phone: values.phone.trim(),
        address: values.fulfillment === "delivery" ? values.address?.trim() : undefined,
        note: values.note?.trim() || undefined,
      });
      void message.success("Đã gửi đơn. Phòng khám sẽ xác nhận với bạn.");
      form.setFieldsValue({ note: undefined });
      onOrdered();
    } catch (error) {
      void message.error(errorText(error));
      // Tồn kho có thể vừa đổi, tải lại danh sách để giỏ khớp với hàng đang bán.
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Giỏ hàng" width="min(520px, 100vw)" forceRender>
      {!lines.length ? (
        <ProfessionalEmpty
          compact
          title="Giỏ hàng trống"
          description="Chọn sản phẩm ở trang cửa hàng rồi quay lại đây để đặt mua."
          primaryLabel="Chọn sản phẩm"
          onPrimary={onClose}
          showActions
          onRefresh={onClose}
        />
      ) : (
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => void submit(values)} className="st-checkout">
          <ul className="st-lines">
            {lines.map(({ product, quantity }) => (
              <li key={product.id}>
                {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <span className="st-thumb"><ImageOff size={22} /></span>}
                <div className="st-line-main">
                  <strong>{product.name}</strong>
                  <span>{formatPrice(product.price)} / {product.unit}</span>
                  {!product.available && <Tag>Tạm hết hàng, hãy bỏ khỏi giỏ</Tag>}
                </div>
                <div className="st-line-side">
                  <Stepper value={quantity} onChange={(next) => setQuantity(product.id, next)} />
                  <b>{formatPrice(product.price * quantity)}</b>
                </div>
              </li>
            ))}
          </ul>

          <Form.Item name="fulfillment" label="Cách nhận hàng">
            <Radio.Group className="st-choice" optionType="button" buttonStyle="solid" size="large"
              options={Object.entries(FULFILLMENT).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item
            name="phone"
            label="Số điện thoại"
            rules={[
              { required: true, whitespace: true, message: "Nhập số điện thoại." },
              { pattern: /^[0-9+\s.-]{8,20}$/, message: "Số điện thoại chưa đúng." },
            ]}
          >
            <Input size="large" maxLength={20} inputMode="tel" autoComplete="tel" />
          </Form.Item>
          {fulfillment === "delivery" && (
            <Form.Item name="address" label="Địa chỉ giao hàng" rules={[{ required: true, whitespace: true, message: "Nhập địa chỉ giao hàng." }]}>
              <Input.TextArea rows={2} maxLength={300} autoComplete="street-address" />
            </Form.Item>
          )}
          <Form.Item name="note" label="Ghi chú (không bắt buộc)">
            <Input maxLength={300} />
          </Form.Item>

          {soldOut.length > 0 && (
            <Alert type="warning" showIcon message="Có sản phẩm đã hết hàng. Bỏ chúng khỏi giỏ để tiếp tục." className="st-alert" />
          )}

          <div className="st-total">
            <span>Tổng cộng</span>
            <strong>{formatPrice(total)}</strong>
          </div>
          <Typography.Text type="secondary">Thanh toán khi nhận hàng. Phòng khám xác nhận đơn sau khi bạn đặt.</Typography.Text>
          <Button type="primary" htmlType="submit" size="large" block loading={busy} disabled={soldOut.length > 0} className="st-submit">
            Đặt hàng
          </Button>
        </Form>
      )}
    </Drawer>
  );
}

function Orders({ onShop }: { onShop: () => void }) {
  const { message, modal } = App.useApp();
  const { data, error, loading, reload } = usePolled(listMyStoreOrders, 30_000);

  const cancel = useCallback(
    (order: ProductOrder) =>
      modal.confirm({
        title: `Hủy đơn ${order.code}?`,
        okText: "Hủy đơn",
        cancelText: "Đóng",
        okButtonProps: { danger: true },
        onOk: async () => {
          try {
            await runOrderAction(order, "cancel");
            void message.success("Đã hủy đơn.");
          } catch (reason) {
            void message.error(errorText(reason));
          }
          await reload();
        },
      }),
    [modal, message, reload],
  );

  if (loading) return <Spin />;
  if (!data) {
    return (
      <Alert
        type="warning"
        showIcon
        message="Chưa tải được đơn hàng"
        description={error}
        action={<Button onClick={() => void reload()}>Thử lại</Button>}
      />
    );
  }
  if (!data.length) {
    return (
      <ProfessionalEmpty
        title="Bạn chưa có đơn hàng"
        description="Các đơn bạn đặt sẽ hiện ở đây, kèm trạng thái xử lý."
        primaryLabel="Xem sản phẩm"
        onPrimary={onShop}
        onRefresh={() => void reload()}
      />
    );
  }
  return (
    <div className="st-orders">
      {data.map((order) => {
        const status = ORDER_STATUS[order.status];
        return (
          <article key={order.id} className="st-order">
            <header>
              <strong>{order.code}</strong>
              <Tag color={status?.color}>{status?.label ?? order.status}</Tag>
              <span className="st-muted">{formatDateTime(order.createdAt)}</span>
            </header>
            <ul>
              {order.items.map((item) => (
                <li key={item.productId}>
                  <span>{item.name} × {item.quantity}</span>
                  <span>{formatPrice(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <footer>
              <div className="st-muted">
                {order.fulfillment ? FULFILLMENT[order.fulfillment] : "Mua tại quầy"}
                {order.fulfillment === "delivery" && order.address ? ` · ${order.address}` : ""}
                {order.status === "cancelled" && order.cancelReason ? ` · Lý do: ${order.cancelReason}` : ""}
              </div>
              <div className="st-order-total">
                <b>{formatPrice(order.total)}</b>
                {order.allowedActions.includes("cancel") && (
                  <Button danger onClick={() => cancel(order)}>Hủy đơn</Button>
                )}
              </div>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
