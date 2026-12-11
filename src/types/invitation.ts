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

export type SlotKind = 'recipientBlock' | 'senderBlock' | 'custom';

export type SlotFontStyle = 'serif' | 'script' | 'sans';
export type SlotMaskShape = 'rect' | 'pill';
export type SlotStyleVariant = 'paper-mask' | 'summit-peach' | 'transparent';

export interface EditableCardSlot {
  id: string;
  kind: SlotKind;
  label: string;
  text: string;
  bindToForm: boolean;
  topPct: number;
  leftPct: number;
  widthPct: number;
  heightPct: number;
  fontStyle: SlotFontStyle;
  fontWeight: 'bold' | 'normal';
  uppercase: boolean;
  align: 'center' | 'left';
  textColor: string;
  maskBgColor: string;
  maskShape: SlotMaskShape;
  styleVariant: SlotStyleVariant;
  coverOriginal: boolean;
}

export interface CustomBackgroundState {
  source: SummitBackgroundSource;
  originalDataUrl: string | null;
  croppedDataUrl: string | null;
  cropLeftHalf: boolean;
  nameplateOnlyOnCustom: boolean;
  multiSlotMode: boolean;
  naturalWidth: number;
  naturalHeight: number;
  fileName: string | null;
}

export interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
  actionLabel?: string;
  actionHref?: string;
}

export interface ExportQueueItem {
  id: string;
  order: number;
  createdAt: string;
  data: InvitationData;
  nameplateRect: {
    topPct: number;
    leftPct: number;
    widthPct: number;
    heightPct: number;
  };
  slotsSnapshot?: EditableCardSlot[];
  imageDataUrl: string;
  status: 'pending' | 'exported';
}
