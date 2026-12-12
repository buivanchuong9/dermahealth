import { Button, Form, Input, InputNumber, Select, Space } from "antd";
import type { Product } from "../../api/pharmacy";
import { formatPrice } from "./meta";

/** Danh sách chọn sản phẩm gợi ý, dùng trong form của bác sĩ và của dược sĩ. */
export default function SuggestionFields({ name, products }: { name: string; products: Product[] }) {
  const form = Form.useFormInstance();
  const chosen: Array<{ productId?: string } | undefined> = Form.useWatch(name, form) ?? [];

  return (
    <Form.List name={name}>
      {(fields, { add, remove }) => (
        <Space direction="vertical" style={{ width: "100%" }}>
          {fields.map((field) => (
            <Space key={field.key} wrap align="start">
              <Form.Item name={[field.name, "productId"]} rules={[{ required: true, message: "Chọn sản phẩm." }]} style={{ marginBottom: 0 }}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="* Chọn sản phẩm"
                  style={{ width: 300 }}
                  options={products.map((product) => ({
                    value: product.id,
                    label: `${product.name} · ${formatPrice(product.price)} · còn ${product.stock} ${product.unit}`,
                    // Không chọn được sản phẩm ngừng bán, hết hàng hoặc đã có trong danh sách.
                    disabled: !product.active || product.stock <= 0 || chosen.some((item) => item?.productId === product.id),
                  }))}
                />
              </Form.Item>
              <Form.Item name={[field.name, "quantity"]} rules={[{ required: true, message: "Nhập số lượng." }]} style={{ marginBottom: 0 }}>
                <InputNumber min={1} precision={0} placeholder="* Số lượng" />
              </Form.Item>
              <Form.Item name={[field.name, "note"]} style={{ marginBottom: 0 }}>
                <Input placeholder="Cách dùng riêng cho khách" maxLength={500} />
              </Form.Item>
              <Button type="link" danger onClick={() => remove(field.name)}>Xóa</Button>
            </Space>
          ))}
          <Button onClick={() => add({ quantity: 1 })}>Thêm sản phẩm</Button>
        </Space>
      )}
    </Form.List>
  );
}
