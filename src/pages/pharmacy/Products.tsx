import { useCallback, useState } from "react";
import { Alert, App, Button, Card, Form, Image, Input, InputNumber, Modal, Space, Switch, Table, Tag, Typography, Upload } from "antd";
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
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Chọn ảnh sản phẩm và xem trước ngay trong cửa sổ thêm/sửa. Ảnh chỉ được gửi lên khi bấm Lưu. */
function ImageField({
  current,
  file,
  onChange,
}: {
  /** Ảnh đang có trên máy chủ (khi sửa). */
  current?: string | null;
  file?: File;
  onChange: (file?: File) => void;
}) {
  const { message } = App.useApp();
  // Dùng data URL thay vì blob URL để không phải giải phóng thủ công (và không hỏng khi React chạy lại hiệu ứng).
  const [preview, setPreview] = useState<string>();
  const pick = (picked: File) => {
    const reader = new FileReader();
    reader.onload = () => setPreview(typeof reader.result === "string" ? reader.result : undefined);
    reader.readAsDataURL(picked);
    onChange(picked);
  };

  const shown = (file ? preview : undefined) ?? current ?? undefined;
  return (
    <div className="product-image-field">
      <div className="product-image-preview">
        {shown ? <img src={shown} alt="Ảnh sản phẩm" /> : <span><ImagePlus size={32} /><small>Chưa có ảnh</small></span>}
      </div>
      <div>
        <Space wrap>
          <Upload
            accept={IMAGE_TYPES.join(",")}
            showUploadList={false}
            beforeUpload={(picked) => {
              if (!IMAGE_TYPES.includes(picked.type)) {
                void message.error("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
              } else if (picked.size > MAX_IMAGE_BYTES) {
                void message.error("Ảnh lớn hơn 5 MB. Chọn ảnh nhỏ hơn.");
              } else {
                pick(picked);
              }
              return Upload.LIST_IGNORE;
            }}
          >
            <Button icon={<ImagePlus size={15} />}>{shown ? "Đổi ảnh" : "Chọn ảnh"}</Button>
          </Upload>
          {file && <Button type="text" onClick={() => onChange(undefined)}>Bỏ ảnh vừa chọn</Button>}
        </Space>
        <Typography.Paragraph type="secondary" style={{ margin: "8px 0 0" }}>
          JPG, PNG hoặc WebP, tối đa 5 MB. Ảnh ngang tỉ lệ 4:3 hiện đẹp nhất trên cửa hàng.
          {file && " Ảnh sẽ được tải lên khi bạn bấm Lưu."}
        </Typography.Paragraph>
      </div>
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
  const [pickedImage, setPickedImage] = useState<File>();
  const { data, error, loading, reload } = usePolled(useCallback(() => listProducts(), []), 30_000);

  const open = (product?: Product) => {
    form.resetFields();
    form.setFieldsValue(product ?? { stock: 0, active: true });
    setPickedImage(undefined);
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
        await uploadProductImage(saved.id, pickedImage);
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
                <ImageField current={editing?.product?.imageUrl} file={pickedImage} onChange={setPickedImage} />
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
