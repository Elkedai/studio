export declare function generateIdFromFsPath(fsPath: string): string;
export declare function generateStemFromFsPath(fsPath: string): string;
export interface MediaItemKeyFields {
    id: string;
    extension: string;
    stem: string;
    path: string;
    fsPath: string;
    [key: string]: unknown;
}
export declare function isSafeStorageKey(key: string): boolean;
export declare function mediaItemFieldsFromKey(key: string): MediaItemKeyFields;
