import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";

/** Vị trí xuất phát: trượt từ hai bên vào, hoặc nhảy nhẹ từ dưới lên. */
const FROM = { left: { x: -140, y: 0 }, right: { x: 140, y: 0 }, up: { x: 0, y: 50 } };

/**
 * Kéo xuống tới đâu thì bung ra tới đó và giữ nguyên; kéo ngược lên để mục
 * trôi xuống khỏi màn hình thì thu lại. Khung ngoài đứng yên để đo vị trí,
 * chỉ lớp trong chuyển động nên không bị nhấp nháy ở mép.
 */
export default function Reveal({ children, delay = 0, className, from = "up" }: {
  children: ReactNode;
  delay?: number;
  className?: string;
  from?: keyof typeof FROM;
}) {
  const [shown, setShown] = useState(false);
  return (
    <motion.div
      viewport={{ amount: 0.2 }}
      onViewportEnter={() => setShown(true)}
      onViewportLeave={(entry) => {
        // top > 0: mục nằm phía dưới, tức là người dùng đang kéo lên
        if (entry && entry.boundingClientRect.top > 0) setShown(false);
      }}
    >
      <motion.div
        className={className}
        initial="hidden"
        animate={shown ? "shown" : "hidden"}
        variants={{
          hidden: { opacity: 0, ...FROM[from], transition: { duration: 0.3 } },
          shown: { opacity: 1, x: 0, y: 0, transition: { type: "spring", stiffness: 120, damping: 15, delay } },
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
