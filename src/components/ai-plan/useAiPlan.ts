import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "antd";
import { getMe } from "../../api/me";
import { createSelfPatient } from "../../api/clinical";
import {
  createAiCreditPurchaseRequest,
  createAiPlanChangeRequest,
  decideAiPlanChange,
  getMyAiEntitlement,
  type AiEntitlement,
  type AiPlan,
} from "../../api/aiEntitlement";
import type { AuthUser } from "../../api/types";

export interface ProfileBasics {
  dob: string;
  gender: string;
  phone: string;
}

const errorMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

/** Gói AI của chính tài khoản đang đăng nhập: dữ liệu và mọi thao tác mua / đổi gói. */
export function useAiPlan(onProfileCreated?: () => Promise<void> | void) {
  const { message, modal } = App.useApp();
  const [entitlement, setEntitlement] = useState<AiEntitlement>();
  const [me, setMe] = useState<AuthUser>();
  const [selectedPlan, setSelectedPlan] = useState<AiPlan>();
  const [selectedCredits, setSelectedCredits] = useState(30);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [profileNeeded, setProfileNeeded] = useState(false);
  const pending = useRef<() => Promise<void>>(undefined);

  const apply = useCallback((next: AiEntitlement) => {
    setEntitlement(next);
    setSelectedCredits((current) =>
      Math.min(next.purchaseMaxCredits, Math.max(next.purchaseMinCredits, current)),
    );
  }, []);
  const reload = useCallback(() => getMyAiEntitlement().then(apply), [apply]);

  useEffect(() => {
    getMyAiEntitlement()
      .then(apply)
      .catch((cause: unknown) => void message.error(errorMessage(cause, "Không tải được gói AI.")));
    getMe().then(setMe).catch(() => undefined);
  }, [apply, message]);

  const send = async (request: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await request();
      await reload();
      setSelectedPlan(undefined);
      setPurchaseOpen(false);
      void message.success(done);
    } catch (cause) {
      void message.error(errorMessage(cause, "Không thể gửi yêu cầu."));
    } finally {
      setBusy(false);
    }
  };

  // Yêu cầu mua được lưu theo hồ sơ bệnh nhân: tài khoản chưa có thì hỏi trước, rồi gửi tiếp.
  const withProfile = async (action: () => Promise<void>) => {
    if (!entitlement?.needsProfile) return action();
    pending.current = action;
    setProfileNeeded(true);
  };

  const createProfile = async (values: ProfileBasics) => {
    setBusy(true);
    try {
      await createSelfPatient({ ...values, phone: values.phone.trim() });
      setProfileNeeded(false);
      await onProfileCreated?.();
      await pending.current?.();
      await reload();
    } catch (cause) {
      void message.error(errorMessage(cause, "Không tạo được hồ sơ."));
    } finally {
      pending.current = undefined;
      setBusy(false);
    }
  };

  const requestPlan = (plan: Pick<AiPlan, "code" | "name">) =>
    withProfile(() =>
      send(
        () => createAiPlanChangeRequest(plan.code),
        `Đã ghi nhận yêu cầu chuyển sang gói ${plan.name}. Gói chỉ thay đổi sau khi được duyệt.`,
      ),
    );

  const requestCredits = () =>
    withProfile(() =>
      send(
        () => createAiCreditPurchaseRequest(selectedCredits),
        "Đã ghi nhận yêu cầu mua lượt AI. Lượt chỉ được cộng sau khi thanh toán được duyệt.",
      ),
    );

  const canDecide = (me?.memberships ?? []).some((membership) =>
    ["super_administrator", "system_administrator", "medical_administrator"].includes(membership.role),
  );
  const pendingPlanChange = entitlement?.pendingRequests.find((request) => request.type === "plan_change");

  const confirmCancelPlanChange = () => {
    if (!pendingPlanChange) return;
    modal.confirm({
      title: "Hủy yêu cầu đổi gói đang chờ duyệt?",
      content: `Yêu cầu đổi sang gói "${pendingPlanChange.planCode}" sẽ bị từ chối.`,
      okText: "Hủy yêu cầu",
      okButtonProps: { danger: true },
      cancelText: "Đóng",
      onOk: () =>
        send(() => decideAiPlanChange(pendingPlanChange.id, "rejected"), "Đã hủy yêu cầu đổi gói."),
    });
  };

  return {
    entitlement,
    me,
    busy,
    reload,
    canDecide,
    pendingPlanChange,
    confirmCancelPlanChange,
    selectedPlan,
    setSelectedPlan,
    selectedCredits,
    setSelectedCredits,
    purchaseOpen,
    setPurchaseOpen,
    requestPlan,
    requestCredits,
    profileNeeded,
    closeProfile: () => setProfileNeeded(false),
    createProfile,
  };
}

export type AiPlanState = ReturnType<typeof useAiPlan>;
