import type { PharmacyStatus, ProductOrderAction, ProductOrderStatus } from "../../api/pharmacy";

export const formatPrice = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} đ`;

export const PHARMACY_STATUS: Record<PharmacyStatus, { label: string; color: string }> = {
  pending: { label: "Chờ gợi ý", color: "orange" },
  suggested: { label: "Đã gợi ý", color: "blue" },
  sold: { label: "Đã bán", color: "green" },
};

export const ORDER_STATUS: Record<ProductOrderStatus, { label: string; color: string }> = {
  new: { label: "Mới đặt", color: "orange" },
  confirmed: { label: "Đã xác nhận", color: "blue" },
  ready: { label: "Sẵn sàng giao", color: "geekblue" },
  completed: { label: "Đã giao", color: "green" },
  cancelled: { label: "Đã hủy", color: "default" },
};

export const ORDER_ACTION: Record<ProductOrderAction, string> = {
  confirm: "Xác nhận đơn",
  ready: "Đã chuẩn bị xong",
  complete: "Đã giao và thu tiền",
  cancel: "Hủy đơn",
};

export const FULFILLMENT = { pickup: "Nhận tại quầy", delivery: "Giao tận nơi" };
