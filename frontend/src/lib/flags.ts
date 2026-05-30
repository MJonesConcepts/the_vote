// Default on; set NEXT_PUBLIC_ENABLE_PRESENCE=0 to disable
export const ENABLE_PRESENCE = process.env.NEXT_PUBLIC_ENABLE_PRESENCE !== '0';

// Default off while the native ZKID enrollment path is being built.
export const ENABLE_ZKID = process.env.NEXT_PUBLIC_ZKID_ENABLED === '1';
