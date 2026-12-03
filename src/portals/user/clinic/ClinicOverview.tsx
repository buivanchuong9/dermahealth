import "./ClinicOverview.css";
import HeroSection from "./HeroSection";
import AboutSection from "./AboutSection";
import ServicesSection from "./ServicesSection";
import GallerySection from "./GallerySection";
import StepsSection from "./StepsSection";
import ContactSection from "./ContactSection";

/** Trang giới thiệu phòng khám, là trang đầu tiên bệnh nhân thấy sau khi đăng nhập. */
export default function ClinicOverview() {
  return (
    <div className="clinic">
      <HeroSection />
      <AboutSection />
      <ServicesSection />
      <GallerySection />
      <StepsSection />
      <ContactSection />
    </div>
  );
}
