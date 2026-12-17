import type { Server } from 'node:http';

export interface BridgeServerOptions {
  port?: number;
  host?: string;
  quiet?: boolean;
}

export function createBridgeServer(options?: BridgeServerOptions): Server;
