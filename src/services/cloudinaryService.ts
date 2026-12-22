const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  bytes: number;
  width: number;
  height: number;
}

export function validateImageFile(file: File | Blob, maxSizeMb = 5): void {
  const mime = file.type;
  if (!ALLOWED_IMAGE_TYPES.includes(mime)) {
    throw new Error('Format file tidak didukung. Gunakan JPG, PNG, atau WebP.');
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`Ukuran file terlalu besar. Maksimum ${maxSizeMb} MB.`);
  }
}

export async function uploadImageToCloudinary(params: {
  file: File | Blob;
  cloudName: string;
  uploadPreset: string;
  folder?: string;
  maxSizeMb?: number;
  fileName?: string;
}): Promise<CloudinaryUploadResult> {
  const cloudName = params.cloudName.trim();
  const uploadPreset = params.uploadPreset.trim();

  if (!cloudName || !uploadPreset) {
    throw new Error(
      'Cloudinary belum dikonfigurasi. Isi Cloud Name dan Unsigned Upload Preset di menu Pengaturan Aplikasi terlebih dahulu.'
    );
  }

  validateImageFile(params.file, params.maxSizeMb ?? 5);

  const formData = new FormData();
  if (params.fileName && !(params.file instanceof File)) {
    formData.append('file', params.file, params.fileName);
  } else {
    formData.append('file', params.file);
  }
  formData.append('upload_preset', uploadPreset);
  if (params.folder) {
    formData.append('folder', params.folder);
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let errMsg = `Upload Cloudinary gagal (${response.status}).`;
    try {
      const json = (await response.json()) as { error?: { message?: string } };
      if (json?.error?.message) errMsg = json.error.message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }

  const data = (await response.json()) as {
    secure_url: string;
    public_id: string;
    bytes: number;
    width: number;
    height: number;
  };

  if (!data.secure_url || !data.secure_url.startsWith('https://')) {
    throw new Error('Respons Cloudinary tidak mengembalikan URL HTTPS yang valid.');
  }

  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    bytes: data.bytes,
    width: data.width,
    height: data.height,
  };
}
