const DATABASE_NAME = 'study-os-vault';
const STORE_NAME = 'documents';

export const getVaultFileFormat = (file) => {
  const name = String(file?.name || '').toLowerCase();
  const type = String(file?.type || '').toLowerCase();
  if (name.endsWith('.pdf') || type === 'application/pdf') return 'pdf';
  if (/\.(txt|md|markdown)$/.test(name)) return 'text';
  if (['text/plain', 'text/markdown'].includes(type)) return 'text';
  return '';
};

const openVault = () =>
  new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('This browser does not support local document storage.'));
      return;
    }

    const request = window.indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open the document vault.'));
  });

const transact = async (mode, operation) => {
  const database = await openVault();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    let result;
    const getTransactionError = () =>
      transaction.error || result?.error || new Error('Document vault operation failed.');
    try {
      result = operation(store);
    } catch (error) {
      database.close();
      reject(error);
      return;
    }
    transaction.oncomplete = () => {
      database.close();
      resolve(result?.result);
    };
    transaction.onerror = () => {
      database.close();
      reject(getTransactionError());
    };
    transaction.onabort = () => {
      database.close();
      reject(getTransactionError());
    };
  });
};

export const saveVaultFile = (file, metadata = {}) =>
  transact('readwrite', (store) =>
    store.put({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      title: metadata.title || file.name,
      chapterId: metadata.chapterId || '',
      subject: metadata.subject || '',
      materialType: ['pyq', 'book'].includes(metadata.materialType) ? metadata.materialType : 'other',
      type: file.type || (getVaultFileFormat(file) === 'pdf' ? 'application/pdf' : 'text/plain'),
      size: file.size,
      addedAt: new Date().toISOString(),
      blob: file,
    }),
  );

export const listVaultFiles = () =>
  transact('readonly', (store) => store.getAll()).then((files) =>
    (files || [])
      .map(({ blob, ...metadata }) => metadata)
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
  );

export const getVaultFile = (id) =>
  transact('readonly', (store) => store.get(id));

export const updateVaultFile = async (id, changes) => {
  const file = await getVaultFile(id);
  if (!file) throw new Error('This PDF is no longer available in the local vault.');
  return transact('readwrite', (store) => store.put({ ...file, ...changes, id, updatedAt: new Date().toISOString() }));
};

export const deleteVaultFile = (id) =>
  transact('readwrite', (store) => store.delete(id));

export const clearVault = () =>
  transact('readwrite', (store) => store.clear());
