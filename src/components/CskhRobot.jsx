// Hình ảnh robot trợ lý CSKH VinClub dùng chung cho nút nổi, thẻ tin và khung chat.
const CSKH_ROBOT_IMAGE = '/assets/aistudio/67B3915C-DEC3-4011-B8CA-4E3267118420_48a4e9e5.png';

export default function CskhRobot({ className = '' }) {
  return (
    <img
      src={CSKH_ROBOT_IMAGE}
      alt=""
      draggable={false}
      aria-hidden="true"
      className={`object-contain ${className}`}
    />
  );
}
