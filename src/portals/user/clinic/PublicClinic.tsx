import { Link } from "react-router-dom";
import { Button } from "antd";
import { AppLogo } from "../../../components/brand";
import ClinicOverview from "./ClinicOverview";
import "./PublicClinic.css";

/** Bản công khai cho khách chưa đăng nhập: không dùng dữ liệu bệnh nhân. */
export default function PublicClinic() {
  return (
    <div className="clinic-public">
      <header className="clinic-public__header">
        <div className="clinic-public__brand">
          <AppLogo size={30} />
          <strong>DermaHealth</strong>
        </div>
        <nav aria-label="Tài khoản">
          <Link to="/login"><Button size="small">Đăng nhập</Button></Link>
          <Link to="/register"><Button size="small" type="primary">Đăng ký</Button></Link>
        </nav>
      </header>
      <main className="clinic-public__scroll">
        <div className="clinic-public__inner">
          <ClinicOverview />
        </div>
      </main>
    </div>
  );
}
