// Minimal types for the zero-dependency packaging build. Production projects can use @types/node.
declare const process: {env:Record<string,string|undefined>; platform:string; version:string; exitCode:number; exit:(code:number)=>never;on:(s:string,cb:()=>void)=>void;};
declare const Buffer: {from:(s:string,enc?:string)=>{toString:(enc:string)=>string};byteLength:(s:string)=>number};
declare module 'node:sqlite' { export class DatabaseSync { constructor(path:string);exec(sql:string):void;prepare(sql:string):{all:(...args:any[])=>unknown[];get:(...args:any[])=>unknown;run:(...args:any[])=>{changes:number}};close():void; } }
declare module 'node:fs' {export function mkdirSync(path:string,opts:unknown):void;export function readFileSync(path:string):unknown;export function appendFileSync(path:string,content:string,opts?:unknown):void;export function existsSync(path:string):boolean;export function statSync(path:string):{size:number};export function renameSync(oldPath:string,newPath:string):void;}
declare module 'node:path' {export function join(...segments:string[]):string;export function dirname(p:string):string;}
declare module 'node:crypto' {export function randomUUID():string;export function createHash(algorithm:string):{update:(data:string)=>{digest:(encoding:string)=>string}};}
declare module 'node:url' {export function fileURLToPath(url:string):string;}
declare module 'node:http' {export function createServer(handler:(req:any,res:any)=>void):{listen:(port:number,hostname:string,cb:()=>void)=>void;on:(event:string,cb:(e:any)=>void)=>void;close:(cb:()=>void)=>void};}

declare module 'node:child_process' { export function spawn(command:string, args:string[],options:{detached?:boolean;stdio:string|string[];windowsHide?:boolean}): {on:(name:string,handler:(event:any)=>void)=>void;once:(name:string,handler:(event:any)=>void)=>void;kill:()=>boolean;unref:()=>void;stdout:{setEncoding:(v:string)=>void;on:(name:string,handler:(data:string)=>void)=>void};stderr:{setEncoding:(v:string)=>void;on:(name:string,handler:(data:string)=>void)=>void;resume:()=>void};stdin:{on:(name:string,handler:(event:any)=>void)=>void;end:(data?:string)=>void}}; }
