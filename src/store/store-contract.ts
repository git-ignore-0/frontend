export const STORE_COMMERCE_HEADER = "X-NFV-Commerce-Contract";
export const STORE_COMMERCE_VERSION = 2;
export const STORE_CONTRACT_UPGRADE_REQUIRED = "commerce_contract_upgrade_required";
export type StoreCommerceVersion = 1 | 2;

export function readStoreCommerceVersion(value: string | null): StoreCommerceVersion | null {
  if (value === null || value === "1") return 1;
  if (value === "2") return 2;
  return null;
}

export function storeCommerceHeaders(version: StoreCommerceVersion): Record<string,string> {
  return version === 2 ? {[STORE_COMMERCE_HEADER]: "2"} : {};
}

export function isStoreContractUpgrade(error:unknown){
 return !!error&&typeof error==="object"&&"code" in error&&error.code===STORE_CONTRACT_UPGRADE_REQUIRED;
}
