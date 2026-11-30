import { WorkspaceLoader } from "@/components/WorkspaceLoader";

export default function Loading() {
  return (
    <WorkspaceLoader
      title="Đang mở không gian học của bạn"
      subtitle="Đang chuẩn bị kho đề thi & phòng luyện IELTS"
      stepText="Đang tải dữ liệu"
    />
  );
}
