export const STORE_COMMERCE_HEADER = "X-NFV-Commerce-Contract";
export const STORE_COMMERCE_VERSION = 2;
export const STORE_SALE_CONFIGURATION_HEADER = "X-NFV-Store-Sale-Configuration";
export const STORE_SALE_CONFIGURATION_VERSION = 1;
export const STORE_CONTRACT_UPGRADE_REQUIRED = "commerce_contract_upgrade_required";
export type StoreCommerceVersion = 1 | 2;
export type StoreSaleConfigurationVersion = typeof STORE_SALE_CONFIGURATION_VERSION;

export function isStoreSaleConfigurationFingerprint(value:unknown):value is string {
  return typeof value==="string"&&value.length===64&&/^[a-f0-9]{64}$/.test(value);
}

export function readStoreCommerceVersion(value: string | null): StoreCommerceVersion | null {
  if (value === null || value === "1") return 1;
  if (value === "2") return 2;
  return null;
}

export function storeCommerceHeaders(version:StoreCommerceVersion,saleConfigurationVersion?:StoreSaleConfigurationVersion):Record<string,string> {
  return {
    ...(version===2?{[STORE_COMMERCE_HEADER]:"2"}:{}),
    ...(saleConfigurationVersion!==undefined?{[STORE_SALE_CONFIGURATION_HEADER]:String(saleConfigurationVersion)}:{}),
  };
}

export function isStoreContractUpgrade(error:unknown){
 return !!error&&typeof error==="object"&&"code" in error&&error.code===STORE_CONTRACT_UPGRADE_REQUIRED;
}
