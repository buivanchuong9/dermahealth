import { useState } from "react";
import { App } from "antd";
import { useNavigate } from "react-router-dom";
import { resolveVisitCode, runVisitAction } from "../../api/visit";
import QrScanner from "../../components/scan/QrScanner";
import { errorText } from "./shared";

/**
 * Quét QR của phiếu rồi mở phiếu. Nếu máy chủ cho phép `check_in`
 * (lễ tân, lượt khám chưa check-in) thì check-in luôn.
 */
export default function VisitScanPanel() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const open = async (code: string) => {
    setBusy(true);
    try {
      const visit = await resolveVisitCode(code);
      if (visit.allowedActions.includes("check_in")) {
        await runVisitAction(visit.appointmentId, "check_in", visit.version);
        void message.success(`Đã check-in cho ${visit.patientName}.`);
      }
      navigate(`/app/visits/${visit.appointmentId}`);
    } catch (error) {
      void message.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return <QrScanner busy={busy} onCode={(code) => void open(code)} />;
}
