export type TemplateId =
  | 'global-summit'
  | 'gold-gala'
  | 'minimal-black'
  | 'seven-years';

export interface InvitationData {
  recipientHonorific: string;
  recipientName: string;
  recipientTitle: string;
  senderName: string;
  senderTitle: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  eventNote: string;
}

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  subtitle: string;
  accentHex: string;
  swatchBg: string;
}

export type ValidationErrors = Partial<Record<keyof InvitationData, string>>;

export type SummitBackgroundSource = 'builtin-photo' | 'custom-upload';

export interface CustomBackgroundState {
  source: SummitBackgroundSource;
  originalDataUrl: string | null;
  croppedDataUrl: string | null;
  cropLeftHalf: boolean;
  nameplateOnlyOnCustom: boolean;
  fileName: string | null;
}

export interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
  actionLabel?: string;
  actionHref?: string;
}
