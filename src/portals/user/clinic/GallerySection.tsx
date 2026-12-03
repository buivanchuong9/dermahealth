import Reveal from "./Reveal";
import { COLLAGE, GALLERY } from "./content";
import "./GallerySection.css";

/** Lưới ô bất đối xứng: một ảnh lớn, ba ảnh nhỏ; rê chuột thì hiện mô tả. */
export default function GallerySection() {
  return (
    <section>
      <Reveal from="left"><h2>Không gian và thiết bị</h2></Reveal>
      <Reveal>
        <div className="clinic-bento">
          {GALLERY.map((item) => (
            <figure key={item.caption} tabIndex={0}>
              <span
                className="clinic-bento__photo"
                role="img"
                aria-label={item.caption}
                style={{ backgroundImage: `url("${COLLAGE}")`, backgroundPosition: item.position }}
              />
              <figcaption>
                <strong>{item.caption}</strong>
                <span>{item.text}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
