import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type MobileRegion = 'global' | 'cn';

export interface Connection {
  id?: string; name: string; mode: 'ssh' | 'url'; url?: string;
  host?: string; port?: number; username?: string; auth?: 'password' | 'key';
  password?: string; privateKey?: string; passphrase?: string;
  service?: 'auto' | 'manual'; remotePort?: number; prepare?: boolean;
  webPassword?: string; hasSecret?: boolean; hasWebPassword?: boolean;
}
export type ScanResult = {cancelled:true} | {url:string;name:string};
export interface AccountState {linked?:boolean;pending?:boolean;account?:{id:string;displayName:string};devices?:{id:string;name:string;online:boolean;sharing:boolean;access:{id:string;scope:string;name:string;ready:boolean}[]}[]}
export interface PushStatus {configured:boolean;enabled:boolean;permission:string;connections:string[];error?:string}
export interface RegionInfo {region:MobileRegion;origin:string}
export interface GeneratedKeyPair {privateKey:string;publicKey:string}
export type ImportedKeyResult = {cancelled:true} | {privateKey:string};

export interface OtaStatusInfo {
  supported: boolean;
  nativeVersion: string;
  contentVersion: string;
  activeBundleVersion: string | null;
  pendingBundleVersion: string | null;
  rolledBackVersion: string | null;
}

export interface OtaProgressEvent {
  stage: string;
  bundleVersion?: string;
  progress: number;
  completedBytes?: number;
  totalBytes?: number;
  completedFiles?: number;
  totalFiles?: number;
}

export interface OtaSyncResult {
  status: 'downloaded' | 'up_to_date' | 'none' | 'skipped' | 'busy' | 'rolled_back' | 'incompatible_native' | 'invalid_signature' | 'invalid_manifest' | 'error';
  bundleVersion?: string;
  minNativeVersion?: string;
  reason?: string;
}

interface RemotePlugin {
  notifications(options:{action:'status'|'enable'|'disable'|'test';id?:string}):Promise<PushStatus>;
  account(options:{action:"status"|"login"|"poll"|"logout"|"devices"|"open"|"redeemCode";deviceId?:string;grantId?:string;sessionId?:string;code?:string}):Promise<AccountState>;
  region(options:{action:'get'|'set';region?:MobileRegion}):Promise<RegionInfo>;
  generateKey(): Promise<GeneratedKeyPair>;
  importKeyFile(): Promise<ImportedKeyResult>;
  confirmOtaBoot(): Promise<void>;
  getOtaStatus(): Promise<OtaStatusInfo>;
  syncOtaBundle(options?: {baseUrl?: string}): Promise<OtaSyncResult>;
  applyPendingOtaBundle(): Promise<{applied: boolean; activeBundleVersion?: string | null}>;
  scanURL(): Promise<ScanResult>;
  list(): Promise<{connections: Connection[]}>;
  save(options: {connection: Connection; copyFromId?: string}): Promise<{connection: Connection}>;
  remove(options: {id: string}): Promise<void>;
  connect(options: {id: string; sessionId?: string}): Promise<{id: string}>;
  disconnect(): Promise<void>;
  status(): Promise<{connected: boolean; id?: string}>;
  addListener(event: 'state', listener: (event: {phase: string}) => void): Promise<PluginListenerHandle>;
  addListener(event: 'notificationOpen', listener: (event: {id: string; sessionId?: string}) => void): Promise<PluginListenerHandle>;
  addListener(event: 'otaProgress', listener: (event: OtaProgressEvent) => void): Promise<PluginListenerHandle>;
}
export const Remote = registerPlugin<RemotePlugin>('VelaRemote');
