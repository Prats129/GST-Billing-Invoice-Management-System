import type {
  platformDetail,
  platformOperationView,
} from '@gst/contracts/platform';
import type { infer as Infer } from 'zod';

export type Detail = Infer<typeof platformDetail>;
export type Operation = Infer<typeof platformOperationView>;
