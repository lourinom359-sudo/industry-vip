import type { PaymentMethod, PaymentProviderAdapterInfo } from '../types/industry';
import { getActiveBearerToken } from './session';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await getActiveBearerToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPaymentProviders(): Promise<PaymentProviderAdapterInfo[]> {
  try {
    const res = await fetch('/api/payments/providers');
    if (!res.ok) return [];
    const data = (await res.json()) as { providers?: PaymentProviderAdapterInfo[] };
    return data.providers || [];
  } catch {
    return [];
  }
}

export async function initiateServerDepositIntent(payload: {
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string;
}): Promise<{ depositId: string; intentHash: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/initiate', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    depositId?: string;
    intentHash?: string;
    error?: string;
  };
  if (!res.ok || !data.depositId || !data.intentHash) {
    throw new Error(data.error || 'Falha na validação do pedido de depósito.');
  }
  return { depositId: data.depositId, intentHash: data.intentHash };
}

export async function validateServerOperation(payload: {
  operationType:
    | 'purchase'
    | 'withdrawal_request'
    | 'admin_deposit_confirm'
    | 'admin_payout'
    | 'admin_lease_revenue';
  targetId: string;
  amount: number;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/finance/validate-operation', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { serverSignature?: string; error?: string };
  if (!res.ok || !data.serverSignature) {
    throw new Error(data.error || 'Falha na validação criptográfica da operação.');
  }
  return data.serverSignature;
}
