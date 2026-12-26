import type { PdfLetterTemplate } from './types';

export const DEFAULT_PDF_TEMPLATES: PdfLetterTemplate[] = [
  {
    id: 'tpl-contract',
    title: 'Hợp đồng thỏa thuận quyền lợi Hội viên VinClub',
    pdfFileName: 'Hop-Dong-Quyen-Loi-Hoi-Vien-VinClub.pdf',
    fileSize: '428 KB',
    requiresSignature: true,
    description:
      'Bản hợp đồng xác nhận hạng thẻ, chính sách hưởng lãi suất 09:00 và điều khoản ký điện tử trực tiếp trong Hòm thư.',
    defaultMessage:
      'Kính gửi Quý hội viên,\n\nBan Quản trị VinClub trân trọng gửi tới Quý khách bản Hợp đồng xác nhận quyền lợi hội viên & điều khoản hưởng lãi suất ưu đãi theo hạng thẻ.\n\nVui lòng kiểm tra kỹ nội dung và thực hiện ký điện tử trực tiếp trong mục Hòm thư để hợp đồng chính thức có hiệu lực.',
  },
  {
    id: 'tpl-quote',
    title: 'Thông báo gói dự án đầu tư ưu đãi & Lộ trình lợi nhuận',
    pdfFileName: 'Thong-Bao-Goi-Dau-Tu-VinClub.pdf',
    fileSize: '365 KB',
    description:
      'Giới thiệu gói đầu tư Vinhomes, Vinpearl, VinFast, Quỹ VinGroup cùng tỷ lệ lợi nhuận và kỳ hạn phút mới nhất.',
    defaultMessage:
      'Kính gửi Quý hội viên, Ban Quản trị VinClub gửi thông tin chi tiết gói dự án đầu tư ưu đãi, kỳ hạn thanh toán gốc & lợi nhuận tự động về ví VNĐ của Quý khách.',
  },
  {
    id: 'tpl-legal',
    title: 'Bộ hồ sơ pháp lý & Xác nhận đối soát tài khoản',
    pdfFileName: 'Ho-So-Phap-Ly-Doi-Soat-VinClub.pdf',
    fileSize: '512 KB',
    description:
      'Chứng từ đối soát giao dịch nạp/rút VNĐ, xác thực tài khoản ngân hàng liên kết và cam kết bảo mật.',
    defaultMessage:
      'Để Quý hội viên hoàn toàn an tâm trong quá trình giao dịch và đầu tư, Ban Quản trị VinClub gửi bộ chứng từ đối soát pháp lý hoàn chỉnh kèm xác nhận bảo mật tài khoản.',
  },
  {
    id: 'tpl-vip',
    title: 'Thư xác nhận nâng hạng thẻ & Đặc quyền VIP Club',
    pdfFileName: 'Xac-Nhan-Dac-Quyen-Hang-The-VIP.pdf',
    fileSize: '254 KB',
    description:
      'Thông báo chính sách cộng lãi 09:00 hàng ngày theo hạng thẻ Member / Gold / Platinum / Diamond.',
    defaultMessage:
      'Ban Quản trị VinClub trân trọng chúc mừng Quý khách đã đủ điều kiện hưởng gói đặc quyền hội viên VIP, tự động cộng lãi 09:00 hàng ngày theo hạng thẻ hiện tại.',
  },
];

function removeDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function escapePdf(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function splitIntoLines(text: string, maxLen = 65): string[] {
  const paragraphs = text.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if ((current + ' ' + word).length <= maxLen) {
        current += ' ' + word;
      } else {
        result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

export function generateValidPdfBlob({
  title,
  recipientName,
  userPhone,
  content,
  propertyTitle,
  dateStr,
  senderName = 'Ban Quan Tri VinClub - Anh Leo',
}: {
  title: string;
  recipientName: string;
  userPhone: string;
  content: string;
  propertyTitle: string;
  dateStr: string;
  senderName?: string;
}): Blob {
  const safeTitle = escapePdf(removeDiacritics(title));
  const safeRecipient = escapePdf(removeDiacritics(recipientName));
  const safePhone = escapePdf(userPhone);
  const safeProp = escapePdf(removeDiacritics(propertyTitle));
  const safeDate = escapePdf(dateStr);
  const safeSender = escapePdf(removeDiacritics(senderName));

  const bodyLines = splitIntoLines(removeDiacritics(content), 64);

  let stream = `BT
/F1 16 Tf
50 760 Td
(HE THONG HOI VIEN VINCLUB - ANH LEO ADMIN) Tj
ET
BT
/F1 9 Tf
50 742 Td
(Van phong quan ly giao dich & Cham soc khach hang cao cap) Tj
ET
BT
/F1 10 Tf
50 725 Td
(=============================================================================) Tj
ET
BT
/F1 13 Tf
50 695 Td
(VAN BAN / THU: ${safeTitle}) Tj
ET
BT
/F1 10 Tf
50 668 Td
(Kinh gui: ${safeRecipient}   |   So dien thoai: ${safePhone}) Tj
ET
BT
/F1 10 Tf
50 650 Td
(Ho so / Du an: ${safeProp}   |   Ngay lap: ${safeDate}) Tj
ET
BT
/F1 10 Tf
50 635 Td
(-----------------------------------------------------------------------------) Tj
ET
BT
/F1 11 Tf
16 TL
50 605 Td
`;

  let y = 605;
  for (const line of bodyLines) {
    stream += `(${escapePdf(line)}) '\n`;
    y -= 16;
    if (y < 165) break;
  }

  stream += `ET
BT
/F1 10 Tf
50 140 Td
(-----------------------------------------------------------------------------) Tj
ET
BT
/F1 10 Tf
360 118 Td
(NGUOI DAI DIEN HOP PHAP) Tj
ET
BT
/F1 9 Tf
360 100 Td
(${safeSender}) Tj
ET
`;

  const streamLength = stream.length;

  const pdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length ${streamLength} >>
stream
${stream}
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000228 00000 n 
${String(250 + streamLength).padStart(10, '0')} 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
${String(320 + streamLength)}
%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function downloadPdfFile(blob: Blob, filename: string): void {
  const finalName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
