import Image from "next/image";
import bieuTuong from "../../public/logo-bieu-tuong.png";
import chu from "../../public/logo-chu.png";
import dayDu from "../../public/logo-egreen.png";
import { cx } from "./ui";

/* Logo Egreen luôn đặt trên nền trắng hoặc rất nhạt, giữ nguyên màu và tỉ lệ gốc. */

export function LogoMark({ size, className }: { size: number; className?: string }) {
  return <Image src={bieuTuong} alt="" width={size} height={size} className={className} />;
}

/** Biểu tượng và chữ EGREEN, dùng ở cỡ nhỏ (không có khẩu hiệu vì chữ quá bé để đọc) */
export function LogoShort({ className, textClassName }: { className?: string; textClassName?: string }) {
  return (
    <span className={cx("flex items-center gap-2.5", className)}>
      <LogoMark size={42} />
      <Image src={chu} alt="Egreen" height={26} className={cx("h-[26px] w-auto", textClassName)} />
    </span>
  );
}

/** Logo đầy đủ kèm khẩu hiệu */
export function LogoFull({ className }: { className?: string }) {
  return <Image src={dayDu} alt="Egreen, Green Solutions for a Sustainable Tomorrow" sizes="380px" className={className} />;
}
