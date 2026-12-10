export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc dữ liệu ảnh.'));
      }
    };
    reader.onerror = () => reject(new Error('Lỗi khi tải tệp ảnh lên.'));
    reader.readAsDataURL(file);
  });
}

export function cropLeftHalfDataUrl(imageSrc: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const halfWidth = Math.max(1, Math.floor(img.naturalWidth / 2));
      const height = Math.max(1, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = halfWidth;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, halfWidth, height, 0, 0, halfWidth, height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Không thể xử lý ảnh nền.'));
    img.src = imageSrc;
  });
}
