import {createHash,randomBytes,randomUUID} from 'crypto';
export function newSecret(){return randomBytes(32).toString('base64url')}
export function hashSecret(secret:string){return createHash('sha256').update(`${process.env.TOKEN_PEPPER}:${secret}`).digest('hex')}
export function memberCode(){return `AJ-${randomBytes(5).toString('hex').toUpperCase()}`}
export function requestId(){return randomUUID()}
export function validIndianMobile(value:string){return /^[6-9]\d{9}$/.test(value)}
