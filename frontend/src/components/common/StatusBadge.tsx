import { Badge } from '@/components/ui/badge';

export function StatusBadge({ status }: { status: string }) {
  const s = status?.toUpperCase() || '';
  if (['APPROVED', 'PUBLISHED', 'CONFIRMED', 'COMPLETED', 'PAID', 'CAPTURED', 'OPEN', 'ACTIVE'].includes(s)) {
    return <Badge variant="emerald">{s.replaceAll('_', ' ')}</Badge>;
  }
  if (['PENDING', 'PENDING_APPROVAL', 'PAYMENT_PENDING', 'REQUESTED', 'PROCESSING', 'IN_PROGRESS'].includes(s)) {
    return <Badge variant="amber">{s.replaceAll('_', ' ')}</Badge>;
  }
  if (['REJECTED', 'FAILED', 'CANCELLED', 'SUSPENDED', 'BLOCKED', 'CLOSED', 'EXPIRED'].includes(s)) {
    return <Badge variant="red">{s.replaceAll('_', ' ')}</Badge>;
  }
  return <Badge variant="slate">{s.replaceAll('_', ' ')}</Badge>;
}
