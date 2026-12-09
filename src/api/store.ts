// Cửa hàng sản phẩm của phòng khám dành cho bệnh nhân: xem, đặt mua không cần lượt khám, xem đơn của mình.
// Hợp đồng đầy đủ: docs/nha-thuoc-api.md, mục "Cửa hàng cho bệnh nhân".
// Máy chủ tính giá, tồn kho và quyết định thao tác được phép; giao diện không tự suy luận.
import { http } from "./http";
import type { Fulfillment, ProductOrder } from "./pharmacy";

/** Sản phẩm đang bán. Không lộ số tồn kho, chỉ cho biết còn hàng hay không. */
export interface StoreProduct {
  id: string;
  name: string;
  /** Đơn vị bán: tuýp, chai, hộp… */
  unit: string;
  /** Giá một đơn vị, VND. */
  price: number;
  /** Công dụng. */
  uses: string;
  /** Cách dùng. */
  usage: string;
  /** Ảnh công khai, dùng thẳng cho thẻ img. */
  imageUrl: string | null;
  /** false khi hết hàng. Sản phẩm ngừng bán thì máy chủ không trả về. */
  available: boolean;
}

export interface StoreOrderInput {
  items: Array<{ productId: string; quantity: number }>;
  fulfillment: Fulfillment;
  phone: string;
  /** Bắt buộc khi `fulfillment` là `delivery`. */
  address?: string;
  note?: string;
}

export const listStoreProducts = () => http.get<StoreProduct[]>("/api/v1/store/products");

/** Đơn của chính người đang đăng nhập, mới nhất trước. Gồm cả đơn gắn lượt khám. */
export const listMyStoreOrders = () => http.get<ProductOrder[]>("/api/v1/store/orders");

export const createStoreOrder = (order: StoreOrderInput) => http.post<ProductOrder>("/api/v1/store/orders", order);
