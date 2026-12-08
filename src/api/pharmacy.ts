// Nhà thuốc của phòng khám: sản phẩm, gợi ý trên phiếu, bán tại quầy và đặt online.
// Hợp đồng đầy đủ: docs/nha-thuoc-api.md
// Máy chủ tính giá, trừ tồn kho và quyết định thao tác được phép; giao diện không tự suy luận.
import { http } from "./http";

export interface Product {
  id: string;
  name: string;
  /** Đơn vị bán: tuýp, chai, hộp… */
  unit: string;
  /** Giá một đơn vị, VND. */
  price: number;
  stock: number;
  /** Công dụng. */
  uses: string;
  /** Cách dùng mặc định. */
  usage: string;
  /** Ảnh công khai, dùng thẳng cho thẻ img. */
  imageUrl: string | null;
  active: boolean;
  version: number;
}

export type ProductInput = Pick<Product, "name" | "unit" | "price" | "stock" | "uses" | "usage" | "active">;

/** Một dòng gợi ý khi gửi lên máy chủ. */
export interface SuggestionInput {
  productId: string;
  quantity: number;
  note?: string;
}

/** Một dòng gợi ý trên phiếu; thông tin sản phẩm do máy chủ điền. */
export interface ProductSuggestion {
  productId: string;
  name: string;
  unit: string;
  price: number;
  uses: string;
  usage: string;
  imageUrl: string | null;
  /** false khi hết hàng hoặc đã ngừng bán. */
  available: boolean;
  quantity: number;
  note: string | null;
  suggestedBy: string;
}

/** Nơi mua tại phòng khám. */
export interface PharmacyCounter {
  floor: string;
  room: string;
  note: string | null;
}

export type ProductOrderStatus = "new" | "confirmed" | "ready" | "completed" | "cancelled";
export type ProductOrderAction = "confirm" | "ready" | "complete" | "cancel";
export type Fulfillment = "pickup" | "delivery";

export interface ProductOrder {
  id: string;
  code: string;
  appointmentId: string | null;
  channel: "online" | "counter";
  status: ProductOrderStatus;
  patientName: string;
  patientCode: string;
  phone: string | null;
  fulfillment: Fulfillment | null;
  address: string | null;
  note: string | null;
  items: Array<{ productId: string; name: string; unit: string; price: number; quantity: number }>;
  total: number;
  createdAt: string;
  cancelReason: string | null;
  allowedActions: ProductOrderAction[];
  version: number;
}

/** Trạng thái của phiếu ở phía nhà thuốc, tách khỏi trạng thái lượt khám. */
export type PharmacyStatus = "pending" | "suggested" | "sold";

/** Phần phiếu khám dược sĩ được xem: không có ảnh bệnh, xét nghiệm, lịch sử. */
export interface PharmacyVisit {
  appointmentId: string;
  status: PharmacyStatus;
  signedAt: string;
  doctorName: string;
  patientName: string;
  patientCode: string;
  dateOfBirth: string | null;
  gender: "male" | "female" | "other" | null;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  diagnosis: string | null;
  advice: string | null;
  medications: Array<{ name: string; dose: string; frequency: string; durationDays: number; instructions?: string }>;
  suggestions: ProductSuggestion[];
  version: number;
}

const id = encodeURIComponent;

export const listProducts = () => http.get<Product[]>("/api/v1/products");

export const createProduct = (input: ProductInput) => http.post<Product>("/api/v1/products", input);

export const updateProduct = (productId: string, input: ProductInput, version: number) =>
  http.patch<Product>(`/api/v1/products/${id(productId)}`, { ...input, version });

export const uploadProductImage = (productId: string, file: File) => {
  const form = new FormData();
  form.set("file", file);
  return http.post<Product>(`/api/v1/products/${id(productId)}/image`, form);
};

export const getPharmacyCounter = () => http.get<PharmacyCounter | null>("/api/v1/pharmacy/counter");

export const savePharmacyCounter = (counter: PharmacyCounter) =>
  http.put<PharmacyCounter>("/api/v1/pharmacy/counter", counter);

export const listPharmacyVisits = () => http.get<PharmacyVisit[]>("/api/v1/pharmacy/visits");

export const scanPharmacyVisit = (code: string) =>
  http.post<PharmacyVisit>("/api/v1/pharmacy/visit-scans", { code });

export const saveSuggestions = (appointmentId: string, version: number, items: SuggestionInput[]) =>
  http.put<PharmacyVisit>(`/api/v1/pharmacy/visits/${id(appointmentId)}/suggestions`, { version, items });

export const recordCounterSale = (
  appointmentId: string,
  version: number,
  items: Array<{ productId: string; quantity: number }>,
) => http.post<PharmacyVisit>(`/api/v1/pharmacy/visits/${id(appointmentId)}/sales`, { version, items });

export const createOnlineOrder = (
  appointmentId: string,
  order: {
    items: Array<{ productId: string; quantity: number }>;
    fulfillment: Fulfillment;
    phone: string;
    address?: string;
    note?: string;
  },
) => http.post<ProductOrder>(`/api/v1/visits/${id(appointmentId)}/product-orders`, order);

export const listProductOrders = () => http.get<ProductOrder[]>("/api/v1/product-orders");

export const runOrderAction = (order: ProductOrder, action: ProductOrderAction, reason?: string) =>
  http.post<ProductOrder>(`/api/v1/product-orders/${id(order.id)}/actions`, {
    action,
    version: order.version,
    reason,
  });
