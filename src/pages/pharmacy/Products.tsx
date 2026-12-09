import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, App, Button, Card, Form, Image, Input, InputNumber, Modal, Slider, Space, Switch, Table, Tag, Typography, Upload } from "antd";
import { ImagePlus } from "lucide-react";
import {
  createProduct,
  getPharmacyCounter,
  listProducts,
  savePharmacyCounter,
  updateProduct,
  uploadProductImage,
  type PharmacyCounter,
  type Product,
  type ProductInput,
} from "../../api/pharmacy";
import { errorText, usePolled } from "../visits/shared";
import { formatPrice } from "./meta";
import "./Products.css";

const required = [{ required: true, whitespace: true, message: "Vui lòng nhập." }];

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Ảnh gốc được thu nhỏ trước khi gửi nên cho phép chọn ảnh lớn hơn giới hạn 5 MB của máy chủ. */
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
/** Mọi ảnh sản phẩm đều chuẩn hóa về khung chữ nhật đứng 3:4 để cửa hàng hiển thị đều nhau. */
const OUT_WIDTH = 900;
const OUT_HEIGHT = 1200;
const MAX_ZOOM = 3;

/** Vị trí ảnh trong khung: zoom 1 là vừa lấp đầy khung; x, y là độ lệch so với giữa khung, tính theo tỉ lệ cạnh khung. */
interface CropView {
  zoom: number;
  x: number;
  y: number;
}

/** Hàm tạo file ảnh đã căn từ trạng thái mới nhất, gọi lúc bấm Lưu. */
type ImageMaker = () => Promise<File>;

/** Tỉ lệ nhỏ nhất để thấy trọn ảnh trong khung. */
const minZoomOf = (bitmap: ImageBitmap) => {
  const ratios = [OUT_WIDTH / bitmap.width, OUT_HEIGHT / bitmap.height];
  return Math.min(...ratios) / Math.max(...ratios);
};

/** Giữ ảnh không hở mép khung khi ảnh lớn hơn khung; ảnh nhỏ hơn thì căn giữa theo chiều đó. */
function clampView(bitmap: ImageBitmap, view: CropView): CropView {
  const zoom = Math.min(Math.max(view.zoom, minZoomOf(bitmap)), MAX_ZOOM);
  const scale = Math.max(OUT_WIDTH / bitmap.width, OUT_HEIGHT / bitmap.height) * zoom;
  const slackX = Math.max(bitmap.width * scale - OUT_WIDTH, 0) / 2 / OUT_WIDTH;
  const slackY = Math.max(bitmap.height * scale - OUT_HEIGHT, 0) / 2 / OUT_HEIGHT;
  return {
    zoom,
    x: Math.min(Math.max(view.x, -slackX), slackX),
    y: Math.min(Math.max(view.y, -slackY), slackY),
  };
}

/** Vẽ khung 3:4 theo vị trí đã chọn, phần ảnh không phủ tới thì để nền trắng. */
function drawFrame(canvas: HTMLCanvasElement, bitmap: ImageBitmap, view: CropView) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const clamped = clampView(bitmap, view);
  const scale = Math.max(OUT_WIDTH / bitmap.width, OUT_HEIGHT / bitmap.height) * clamped.zoom * (width / OUT_WIDTH);
  const drawWidth = bitmap.width * scale;
  const drawHeight = bitmap.height * scale;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, (width - drawWidth) / 2 + clamped.x * width, (height - drawHeight) / 2 + clamped.y * height, drawWidth, drawHeight);
}

/** Chọn ảnh sản phẩm, kéo để chọn góc đẹp, phóng to thu nhỏ; xem trước đúng khung 3:4 sẽ lưu. Ảnh chỉ được gửi lên khi bấm Lưu. */
function ImageField({
  current,
  picked,
  onChange,
}: {
  /** Ảnh đang có trên máy chủ (khi sửa). */
  current?: string | null;
  /** Đã chọn ảnh mới, chưa gửi lên. */
  picked: boolean;
  onChange: (make?: ImageMaker) => void;
}) {
  const { message } = App.useApp();
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  const [view, setView] = useState<CropView>({ zoom: 1, x: 0, y: 0 });
  const [name, setName] = useState("san-pham");
  const [working, setWorking] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  // Bản mới nhất để hàm tạo file lúc Lưu luôn dùng đúng vị trí đang xem.
  const latest = useRef<{ bitmap?: ImageBitmap; view: CropView; name: string }>({ view, name });

  useEffect(() => {
    latest.current = { bitmap, view, name };
    if (bitmap && canvas.current) drawFrame(canvas.current, bitmap, view);
  }, [bitmap, view, name]);

  // Đóng ảnh đã giải mã khi đổi ảnh hoặc đóng cửa sổ.
  useEffect(() => () => bitmap?.close(), [bitmap]);

  const make: ImageMaker = async () => {
    const { bitmap: source, view: position, name: base } = latest.current;
    if (!source) throw new Error("Chưa có ảnh.");
    const out = document.createElement("canvas");
    out.width = OUT_WIDTH;
    out.height = OUT_HEIGHT;
    drawFrame(out, source, position);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) throw new Error("Không tạo được ảnh.");
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  };

  const pick = async (file: File) => {
    setWorking(true);
    try {
      const decoded = await createImageBitmap(file);
      setBitmap(decoded);
      setView({ zoom: 1, x: 0, y: 0 });
      setName(file.name.replace(/\.[^.]+$/, "") || "san-pham");
      onChange(make);
    } catch {
      void message.error("Không đọc được ảnh này. Thử ảnh khác.");
    } finally {
      setWorking(false);
    }
  };

  const clear = () => {
    setBitmap(undefined);
    onChange(undefined);
  };

  /** Nạp ảnh đang có trên máy chủ vào khung chỉnh để căn lại. Ảnh công khai cùng origin nên đọc được trực tiếp. */
  const editCurrent = async () => {
    if (!current) return;
    setWorking(true);
    try {
      const response = await fetch(current);
      if (!response.ok) throw new Error("Không tải được ảnh hiện tại.");
      const blob = await response.blob();
      await pick(new File([blob], "san-pham", { type: blob.type || "image/jpeg" }));
    } catch (failure) {
      void message.error(failure instanceof Error ? failure.message : "Không tải được ảnh hiện tại.");
      setWorking(false);
    }
  };

  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || !bitmap) return;
    const box = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - drag.current.x) / box.width;
    const dy = (event.clientY - drag.current.y) / box.height;
    drag.current = { x: event.clientX, y: event.clientY };
    setView((previous) => clampView(bitmap, { ...previous, x: previous.x + dx, y: previous.y + dy }));
  };

  const minZoom = bitmap ? minZoomOf(bitmap) : 1;
  return (
    <div className="product-image-field">
      <div className="product-image-preview">
        {bitmap ? (
          <canvas
            ref={canvas}
            width={450}
            height={600}
            className="product-image-canvas"
            aria-label="Kéo để chọn góc ảnh"
            onPointerDown={(event) => {
              drag.current = { x: event.clientX, y: event.clientY };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={move}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          />
        ) : current ? (
          <img src={current} alt="Ảnh sản phẩm" />
        ) : (
          <span><ImagePlus size={32} /><small>Chưa có ảnh</small></span>
        )}
      </div>

      {bitmap && (
        <>
          <Typography.Text type="secondary">Kéo ảnh để chọn góc đẹp, kéo thanh bên dưới để phóng to hoặc thu nhỏ.</Typography.Text>
          <Slider
            min={minZoom}
            max={MAX_ZOOM}
            step={0.01}
            value={view.zoom}
            tooltip={{ open: false }}
            onChange={(zoom) => setView((previous) => clampView(bitmap, { ...previous, zoom }))}
          />
          <Space wrap size={8}>
            <Button size="small" onClick={() => setView({ zoom: 1, x: 0, y: 0 })}>Vừa khung</Button>
            <Button size="small" onClick={() => setView({ zoom: minZoom, x: 0, y: 0 })}>Thấy cả ảnh</Button>
          </Space>
        </>
      )}

      <Space wrap>
        <Upload
          accept={IMAGE_TYPES.join(",")}
          showUploadList={false}
          beforeUpload={(file) => {
            if (!IMAGE_TYPES.includes(file.type)) {
              void message.error("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
            } else if (file.size > MAX_SOURCE_BYTES) {
              void message.error("Ảnh lớn hơn 20 MB. Chọn ảnh nhỏ hơn.");
            } else {
              void pick(file);
            }
            return Upload.LIST_IGNORE;
          }}
        >
          <Button icon={<ImagePlus size={15} />} loading={working}>{bitmap || current ? "Đổi ảnh" : "Chọn ảnh"}</Button>
        </Upload>
        {current && !bitmap && <Button onClick={() => void editCurrent()} loading={working}>Căn lại ảnh hiện tại</Button>}
        {picked && <Button type="text" onClick={clear}>Bỏ thay đổi ảnh</Button>}
      </Space>
      <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
        Ảnh tự được đưa về khung chữ nhật đứng 3:4 (JPG, PNG hoặc WebP) để mọi sản phẩm hiện đều nhau.
        {picked && " Ảnh sẽ được tải lên khi bạn bấm Lưu."}
      </Typography.Paragraph>
    </div>
  );
}

/** Nơi mua hiện trên phiếu của khách. */
function CounterCard() {
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);
  // Chỉ tải một lần để không đè lên nội dung đang gõ.
  const { data, error, loading } = usePolled(useCallback(() => getPharmacyCounter(), []), 2_147_000_000);

  const save = async (values: PharmacyCounter) => {
    setSaving(true);
    try {
      await savePharmacyCounter(values);
      void message.success("Đã lưu nơi mua.");
    } catch (failure) {
      void message.error(errorText(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card size="small" title="Nơi mua tại phòng khám (hiện trên phiếu của khách)" loading={loading}>
      {error && <Alert type="warning" showIcon message={error} style={{ marginBottom: 12 }} />}
      <Form layout="inline" initialValues={data ?? undefined} onFinish={(values: PharmacyCounter) => void save(values)}>
        <Form.Item name="floor" label="Tầng" rules={required}><Input placeholder="Tầng 1" maxLength={50} /></Form.Item>
        <Form.Item name="room" label="Phòng / quầy" rules={required}><Input placeholder="Quầy thuốc P.102" maxLength={100} /></Form.Item>
        <Form.Item name="note" label="Ghi chú"><Input placeholder="Giờ bán 8:00 - 20:00" maxLength={200} /></Form.Item>
        <Button type="primary" htmlType="submit" loading={saving}>Lưu</Button>
      </Form>
    </Card>
  );
}

export default function Products() {
  const { message } = App.useApp();
  const [form] = Form.useForm<ProductInput>();
  // product undefined: đang thêm mới.
  const [editing, setEditing] = useState<{ product?: Product }>();
  const [saving, setSaving] = useState(false);
  // Ảnh vừa chọn trong cửa sổ, chưa gửi lên.
  const [pickedImage, setPickedImage] = useState<{ make: ImageMaker }>();
  // Đổi mỗi lần mở cửa sổ để phần chọn ảnh bắt đầu lại từ trống.
  const [session, setSession] = useState(0);
  const { data, error, loading, reload } = usePolled(useCallback(() => listProducts(), []), 30_000);

  const open = (product?: Product) => {
    form.resetFields();
    form.setFieldsValue(product ?? { stock: 0, active: true });
    setPickedImage(undefined);
    setSession((value) => value + 1);
    setEditing({ product });
  };

  const run = async (task: () => Promise<unknown>, done: string) => {
    setSaving(true);
    try {
      await task();
      setEditing(undefined);
      void message.success(done);
    } catch (failure) {
      void message.error(errorText(failure));
    } finally {
      setSaving(false);
      await reload();
    }
  };

  /** Lưu thông tin trước, rồi gửi ảnh (nếu có) cho sản phẩm vừa lưu. */
  const save = async (values: ProductInput) => {
    const product = editing?.product;
    setSaving(true);
    let saved: Product;
    try {
      saved = product ? await updateProduct(product.id, values, product.version) : await createProduct(values);
    } catch (failure) {
      void message.error(errorText(failure));
      setSaving(false);
      await reload();
      return;
    }
    if (pickedImage) {
      try {
        await uploadProductImage(saved.id, await pickedImage.make());
      } catch (failure) {
        // Sản phẩm đã lưu: giữ cửa sổ mở trên chính sản phẩm đó để thử lại ảnh mà không tạo trùng.
        void message.warning(`Đã lưu sản phẩm nhưng chưa tải được ảnh: ${errorText(failure)}`);
        setEditing({ product: saved });
        setSaving(false);
        await reload();
        return;
      }
    }
    setEditing(undefined);
    setPickedImage(undefined);
    void message.success("Đã lưu sản phẩm.");
    setSaving(false);
    await reload();
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Sản phẩm & quầy thuốc</Typography.Title>
      <CounterCard />
      <Button type="primary" onClick={() => open()}>Thêm sản phẩm</Button>
      {error && <Alert type="error" showIcon message="Không tải được sản phẩm" description={error} />}
      <Table<Product>
        rowKey="id"
        loading={loading}
        dataSource={data ?? []}
        scroll={{ x: 860 }}
        locale={{ emptyText: "Chưa có sản phẩm." }}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        columns={[
          {
            title: "Ảnh",
            width: 80,
            render: (_, row) => (row.imageUrl ? <Image src={row.imageUrl} alt={row.name} width={56} height={56} style={{ objectFit: "cover" }} /> : "—"),
          },
          { title: "Tên", dataIndex: "name" },
          { title: "Giá", render: (_, row) => `${formatPrice(row.price)} / ${row.unit}` },
          { title: "Tồn kho", render: (_, row) => (row.stock > 0 ? row.stock : <Tag color="red">Hết hàng</Tag>) },
          { title: "Trạng thái", render: (_, row) => <Tag color={row.active ? "green" : "default"}>{row.active ? "Đang bán" : "Ngừng bán"}</Tag> },
          {
            title: "Thao tác",
            render: (_, row) => (
              <Space wrap>
                <Button onClick={() => open(row)}>Sửa</Button>
                <Upload
                  accept="image/jpeg,image/png,image/webp"
                  showUploadList={false}
                  beforeUpload={(file) => {
                    void run(() => uploadProductImage(row.id, file), "Đã tải ảnh lên.");
                    return false;
                  }}
                >
                  <Button>{row.imageUrl ? "Đổi ảnh" : "Thêm ảnh"}</Button>
                </Upload>
              </Space>
            ),
          },
        ]}
      />
      <Modal
        open={Boolean(editing)}
        title={editing?.product ? "Sửa sản phẩm" : "Thêm sản phẩm"}
        okText="Lưu"
        cancelText="Đóng"
        width="min(960px, calc(100vw - 32px))"
        confirmLoading={saving}
        onOk={() => form.submit()}
        onCancel={() => {
          setEditing(undefined);
          setPickedImage(undefined);
        }}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={(values) => void save(values)}>
          <div className="product-form">
            <div className="product-form__image">
              <Form.Item label="Ảnh sản phẩm">
                <ImageField
                  key={session}
                  current={editing?.product?.imageUrl}
                  picked={Boolean(pickedImage)}
                  onChange={(make) => setPickedImage(make ? { make } : undefined)}
                />
              </Form.Item>
            </div>
            <div className="product-form__fields">
              <Form.Item name="name" label="Tên sản phẩm" rules={required}><Input maxLength={200} /></Form.Item>
              <Space wrap align="start">
                <Form.Item name="unit" label="Đơn vị" rules={required}><Input placeholder="Tuýp, chai, hộp" maxLength={30} /></Form.Item>
                <Form.Item name="price" label="Giá (đ)" rules={[{ required: true, message: "Nhập giá." }]}><InputNumber min={0} precision={0} step={1000} style={{ width: 160 }} /></Form.Item>
                <Form.Item name="stock" label="Tồn kho" rules={[{ required: true, message: "Nhập tồn kho." }]}><InputNumber min={0} precision={0} /></Form.Item>
              </Space>
              <Form.Item name="uses" label="Công dụng" rules={required}><Input.TextArea rows={3} maxLength={1000} /></Form.Item>
              <Form.Item name="usage" label="Cách dùng" rules={required}><Input.TextArea rows={3} maxLength={1000} /></Form.Item>
              <Form.Item name="active" label="Đang bán" valuePropName="checked"><Switch /></Form.Item>
            </div>
          </div>
        </Form>
      </Modal>
    </Space>
  );
}
