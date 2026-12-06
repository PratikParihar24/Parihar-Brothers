import { apiClient, getStoredUser } from '../api/client';
import { db, type DbKhataCustomer, type DbKhataEntry } from '../db/schema';

export interface KhataActivityLog {
  id: string;
  customerId: string;
  date: string;
  timestamp: string;
  user: string;
  source: 'Bill' | 'Payment' | 'Manual';
  billAmount: string;
  paidAmount: string;
  notes?: string;
}

const LOGS_STORAGE_KEY = 'pb_khata_logs';

export const getKhataLogs = (customerId: string): KhataActivityLog[] => {
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    if (!raw) return [];
    const all: KhataActivityLog[] = JSON.parse(raw);
    return all
      .filter((l) => l.customerId === customerId)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
};

const appendKhataLog = (log: Omit<KhataActivityLog, 'id' | 'timestamp' | 'user'>) => {
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    const all: KhataActivityLog[] = raw ? JSON.parse(raw) : [];
    const user = getStoredUser();
    all.push({
      ...log,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      user: user?.full_name || user?.username || 'Staff',
    });
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
};

export const createKhataCustomer = async (payload: {
  name: string;
  phone?: string;
  notes?: string;
}): Promise<DbKhataCustomer> => {
  const now = new Date().toISOString();
  const customer: DbKhataCustomer = {
    id: crypto.randomUUID(),
    name: payload.name.trim(),
    phone: payload.phone?.trim() || '',
    notes: payload.notes?.trim() || '',
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  await db.khataCustomers.put(customer);

  if (navigator.onLine) {
    apiClient('/khata-customers/', {
      method: 'POST',
      body: JSON.stringify(customer),
    }).catch((err) => {
      console.warn('Khata customer saved locally; backend sync failed:', err);
    });
  }

  return customer;
};

export const saveKhataEntry = async (payload: {
  id?: string;
  customer: string;
  date: string;
  bill_amount: string;
  paid_amount: string;
  notes?: string;
  photo_urls: string[];
  source?: 'Bill' | 'Payment' | 'Manual';
}): Promise<DbKhataEntry> => {
  const now = new Date().toISOString();
  const isUpdate = Boolean(payload.id);
  const id = payload.id || crypto.randomUUID();

  const existing = isUpdate ? await db.khataEntries.get(id) : undefined;
  const entry: DbKhataEntry = {
    id,
    customer: payload.customer,
    date: payload.date,
    bill_amount: Number(payload.bill_amount || 0).toFixed(2),
    paid_amount: Number(payload.paid_amount || 0).toFixed(2),
    notes: payload.notes?.trim() || '',
    photo_urls: payload.photo_urls || [],
    created_at: existing?.created_at || now,
    updated_at: now,
  };

  await db.khataEntries.put(entry);

  appendKhataLog({
    customerId: payload.customer,
    date: payload.date,
    source: payload.source || 'Manual',
    billAmount: entry.bill_amount,
    paidAmount: entry.paid_amount,
    notes: entry.notes,
  });

  // Sync to backend in background so UI never freezes on slow/sleeping server
  if (navigator.onLine) {
    const req = isUpdate
      ? apiClient(`/khata-entries/${id}/`, {
          method: 'PATCH',
          body: JSON.stringify(entry),
        })
      : apiClient('/khata-entries/', {
          method: 'POST',
          body: JSON.stringify(entry),
        });

    req.catch((err) => {
      console.warn('Khata entry saved locally; backend sync failed:', err);
    });
  }

  return entry;
};

export const deleteKhataEntry = async (id: string): Promise<void> => {
  await db.khataEntries.delete(id);
  if (navigator.onLine) {
    try {
      await apiClient(`/khata-entries/${id}/`, { method: 'DELETE' });
    } catch (err) {
      console.warn('Failed to delete khata entry on backend:', err);
    }
  }
};

export const deleteKhataCustomer = async (id: string): Promise<void> => {
  await db.transaction('rw', db.khataCustomers, db.khataEntries, async () => {
    await db.khataEntries.where('customer').equals(id).delete();
    await db.khataCustomers.delete(id);
  });
  if (navigator.onLine) {
    try {
      await apiClient(`/khata-customers/${id}/`, { method: 'DELETE' });
    } catch (err) {
      console.warn('Failed to delete khata customer on backend:', err);
    }
  }
};

export const calculateCustomerDue = (entries: DbKhataEntry[]): number => {
  return entries.reduce((sum, e) => {
    const bill = parseFloat(e.bill_amount || '0');
    const paid = parseFloat(e.paid_amount || '0');
    return sum + (bill - paid);
  }, 0);
};
