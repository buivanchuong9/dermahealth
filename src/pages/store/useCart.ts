import { useCallback, useEffect, useState } from "react";

const KEY = "dermahealth:store:cart";
export const MAX_QUANTITY = 99;

type Cart = Record<string, number>;

/** Đọc giỏ đã lưu; dữ liệu hỏng thì coi như giỏ trống. */
function read(): Cart {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).flatMap(([id, quantity]) =>
        typeof quantity === "number" && Number.isInteger(quantity) && quantity > 0
          ? [[id, Math.min(quantity, MAX_QUANTITY)]]
          : [],
      ),
    );
  } catch {
    return {};
  }
}

/** Giỏ hàng lưu trong máy, giữ lại khi tải lại trang. Số lượng 0 nghĩa là bỏ khỏi giỏ. */
export function useCart() {
  const [cart, setCart] = useState<Cart>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(cart));
    } catch {
      // không lưu được thì chỉ giữ trong phiên này
    }
  }, [cart]);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setCart((previous) => {
      const next = { ...previous };
      const clamped = Math.min(Math.max(Math.floor(quantity) || 0, 0), MAX_QUANTITY);
      if (clamped === 0) delete next[productId];
      else next[productId] = clamped;
      return next;
    });
  }, []);

  /** Bỏ các sản phẩm không còn trong danh sách bán. */
  const keepOnly = useCallback((ids: string[]) => {
    setCart((previous) => {
      const known = new Set(ids);
      const entries = Object.entries(previous).filter(([id]) => known.has(id));
      return entries.length === Object.keys(previous).length ? previous : Object.fromEntries(entries);
    });
  }, []);

  const clear = useCallback(() => setCart({}), []);

  return { cart, setQuantity, keepOnly, clear };
}
