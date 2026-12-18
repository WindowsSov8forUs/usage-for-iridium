export interface QuotaPayload {
  providers: ProviderQuota[];
}

export interface ProviderQuota {
  provider: string;
  planType?: string;
  partial?: boolean;
  windows?: QuotaWindow[];
  balance?: Balance[];
  credits?: QuotaCredits;
}

export interface QuotaWindow {
  group: string;
  model?: string;
  percent: number;
  resetsAt?: number;
}

export interface Balance {
  currency: string;
  total: number;
  granted: number;
  toppedUp: number;
}

export interface QuotaCredits {
  remaining: number;
  currency?: string;
}

export interface ProviderQuery {
  provider: string;
  baseUrl: string;
  getApiKey(provider: string): string | undefined | Promise<string | undefined>;
}

export function createQuota(): {
  query(input: ProviderQuery): Promise<QuotaPayload | undefined>;
  stop(): void;
};
