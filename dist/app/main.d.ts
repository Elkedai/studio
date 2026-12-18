import { CollectionInfo } from '@nuxt/content';
import { CollectionItemBase } from '@nuxt/content';
import { CollectionType } from '@nuxt/content';
import { ComponentData } from 'nuxt-component-meta';
import { ComputedRef } from 'vue';
import { DataCollectionItemBase } from '@nuxt/content';
import { EditorOptions } from '@nuxt/content';
import { JSType } from 'untyped';
import { MarkdownDocument } from 'comark';
import { PageCollectionItemBase } from '@nuxt/content';
import { RouteLocationNormalized } from 'vue-router';

export declare type ActionHandlerParams = {
    [StudioItemActionId.CreateDocumentFolder]: CreateFolderParams;
    [StudioItemActionId.CreateMediaFolder]: CreateFolderParams;
    [StudioItemActionId.CreateDocument]: CreateFileParams;
    [StudioItemActionId.UploadMedia]: UploadMediaParams;
    [StudioItemActionId.RevertItem]: TreeItem;
    [StudioItemActionId.RenameItem]: TreeItem | RenameFileParams;
    [StudioItemActionId.DeleteItem]: TreeItem;
    [StudioItemActionId.DuplicateItem]: TreeItem;
    [StudioItemActionId.RevertAllItems]: never;
    [StudioBranchActionId.PublishBranch]: PublishBranchParams;
};

/**
 * AI feature limits and constraints
 */
export declare const AI_LIMITS: {
    /** Maximum selection length for AI transforms (in characters) */
    readonly MAX_SELECTION_LENGTH: 1000;
    /** Maximum tokens for diff computation (LCS is O(n*m)) */
    readonly MAX_DIFF_TOKENS: 500;
    /** Maximum context length for collection guidelines (in characters) */
    readonly MAX_CONTEXT_LENGTH: 16000;
    /** Context sent before cursor for continue mode (in characters) */
    readonly CONTINUE_PREVIOUS_CONTEXT: 400;
    /** Context sent after cursor for continue mode (in characters) */
    readonly CONTINUE_NEXT_CONTEXT: 200;
};

export declare interface AIGenerateOptions {
    prompt?: string;
    previousContext?: string;
    nextContext?: string;
    mode?: AIMode;
    language?: string;
    selectionLength?: number;
    fsPath?: string;
    collectionName?: string;
    hintOptions?: AIHintOptions;
}

export declare interface AIHintOptions {
    cursor: CursorContext;
    previousNodeType?: string;
    headingText?: string;
    currentComponent?: string;
    currentSlot?: string;
}

/**
 * Shared AI types used across frontend and backend
 */
export declare type AIMode = 'continue' | 'fix' | 'improve' | 'simplify' | 'translate';

/**
 * Callbacks for AI transform accept/decline actions
 */
export declare interface AITransformCallbacks {
    onAccept: () => void;
    onDecline: () => void;
}

export declare enum AudioFileExtension {
    MP3 = "mp3",
    WAV = "wav",
    OGG = "ogg",
    M4A = "m4a",
    AAC = "aac",
    FLAC = "flac"
}

export declare interface BaseItem {
    id: string;
    fsPath?: string;
    extension: string;
    stem: string;
    path?: string;
}

export declare const COMMAND_KEYS: readonly ["style", "insert", "paragraph", "heading1", "heading2", "heading3", "heading4", "bulletList", "orderedList", "blockquote", "codeBlock", "bold", "italic", "strike", "code", "image", "video", "horizontalRule", "table"];

export declare interface CommandConfig {
    exclude?: CommandKey[];
}

export declare type CommandKey = typeof COMMAND_KEYS[number];

export declare interface CommitFilesOptions extends GitBaseOptions {
    files: RawFile[];
    message: string;
}

export declare interface CommitResult {
    success: boolean;
    commitSha: string;
    url: string;
}

export declare interface ComponentMeta {
    name: string;
    path: string;
    nuxtUI?: boolean;
    meta: {
        props: ComponentData['meta']['props'];
        slots: ComponentData['meta']['slots'];
        events: ComponentData['meta']['events'];
        studio?: StudioComponentMeta;
    };
}

export declare interface ContentConflict {
    remoteContent: string;
    localContent: string;
}

export declare enum ContentFileExtension {
    Markdown = "md",
    YAML = "yaml",
    YML = "yml",
    JSON = "json"
}

export declare interface CreateFileParams {
    fsPath: string;
    content: string;
}

export declare interface CreateFolderParams {
    fsPath: string;
}

export declare type CursorContext = 'heading-new' | 'heading-continue' | 'heading-middle' | 'paragraph-new' | 'paragraph-continue' | 'paragraph-middle' | 'sentence-new';

export declare interface DatabaseDataItem extends DataCollectionItemBase, BaseItem {
    [key: string]: unknown;
}

export declare interface DatabaseItem extends CollectionItemBase, BaseItem {
    [key: string]: unknown;
}

export declare interface DatabasePageItem extends Omit<PageCollectionItemBase, 'body' | 'excerpt'>, BaseItem {
    path: string;
    body: MarkdownDocument;
    [key: string]: unknown;
}

declare const _default: {};
export default _default;

/**
 * Diff part for AI transform highlighting
 */
export declare interface DiffPart {
    type: 'added' | 'removed' | 'unchanged';
    text: string;
}

export declare interface DraftItem<T = DatabaseItem | MediaItem> {
    fsPath: string;
    status: DraftStatus;
    remoteFile?: GitFile;
    original?: T;
    modified?: T;
    /**
     * - Buffer media content
     */
    raw?: string | Buffer;
    /**
     * Version of the draft
     * Incremented when the draft is updated
     * Used to detect changes when the draft is saved
     */
    version?: number;
    /**
     * Content conflict detection
     */
    conflict?: ContentConflict;
    /**
     * Marks the draft as "the user explicitly accepted the comark
     * formatting for this file." Even if there is no manual updates from the editor.
     *
     * Set by `useDraftDocuments.applyFormatting(fsPath)`, cleared by `revert`.
     */
    formattingApplied?: boolean;
}

export declare enum DraftStatus {
    Deleted = "deleted",
    Created = "created",
    Updated = "updated",
    Pristine = "pristine"
}

export declare type EditorMode = 'code' | 'tiptap';

export declare interface ExtensionConfig {
    allowed: string[];
    default?: string;
    editable: boolean;
}

export declare type FormInputsTypes = JSType | 'icon' | 'media' | 'file' | 'date' | 'datetime' | 'textarea';

export declare type FormItem = {
    id: string;
    type: FormInputsTypes;
    key?: string;
    value?: unknown;
    default?: unknown;
    options?: string[];
    title: string;
    icon?: string;
    children?: FormTree;
    disabled?: boolean;
    hidden?: boolean;
    toggleable?: boolean;
    custom?: boolean;
    arrayItemForm?: FormItem;
    label?: string;
    description?: string;
    tooltip?: string;
};

export declare type FormTree = Record<string, FormItem>;

export declare interface GitBaseOptions {
    owner: string;
    repo: string;
    branch: string;
    authorName: string;
    authorEmail: string;
}

export declare interface GitFile {
    provider: GitProviderType;
    name: string;
    path: string;
    sha: string;
    size: number;
    url: string;
    content?: string;
    encoding?: 'utf-8' | 'base64';
}

export declare interface GithubFile extends GitFile {
    html_url: string;
    git_url: string;
    download_url: string;
    type: string;
    _links: {
        self: string;
        git: string;
        html: string;
    };
}

export declare interface GitLabFile extends GitFile {
    file_path: string;
    ref: string;
    blob_id: string;
    commit_id: string;
    last_commit_id: string;
}

export declare interface GitOptions extends GitBaseOptions {
    provider: GitProviderType | null;
    rootDir: string;
    token: string;
    instanceUrl?: string;
}

export declare interface GitProviderAPI {
    fetchFile(path: string, options?: {
        cached?: boolean;
    }): Promise<GitFile | null>;
    commitFiles(files: RawFile[], message: string): Promise<CommitResult | null>;
    getRepositoryUrl(): string;
    getBranchUrl(): string;
    getCommitUrl(sha: string): string;
    getFileUrl(feature: StudioFeature, fsPath: string): string;
    getRepositoryInfo(): {
        owner: string;
        repo: string;
        branch: string;
        provider: GitProviderType | null;
    };
}

export declare type GitProviderType = 'github' | 'gitlab';

export declare enum ImageFileExtension {
    PNG = "png",
    JPG = "jpg",
    JPEG = "jpeg",
    SVG = "svg",
    WEBP = "webp",
    AVIF = "avif",
    ICO = "ico",
    GIF = "gif"
}

export declare interface MarkdownParsingOptions {
    compress?: boolean;
    collectionType?: CollectionType;
    preserveLinkAttributes?: boolean;
}

export declare interface MediaConfig {
    external: boolean;
    publicUrl?: string;
}

export declare type MediaFileExtension = ImageFileExtension | AudioFileExtension | VideoFileExtension;

export declare interface MediaItem extends BaseItem {
    [key: string]: unknown;
}

export declare interface PublishBranchParams {
    commitMessage: string;
}

export declare interface RawFile {
    path: string;
    content: string | null;
    status: DraftStatus;
    encoding?: 'utf-8' | 'base64';
}

export declare interface RenameFileParams {
    item: TreeItem;
    newFsPath: string;
}

export declare interface Repository {
    provider: GitProviderType | null;
    owner: string;
    repo: string;
    branch: string;
    rootDir: string;
    /**
     * Can be used to specify the instance URL for self-hosted GitLab instances.
     * @default 'https://gitlab.com'
     */
    instanceUrl?: string;
}

export declare interface StudioAction<K extends StudioItemActionId | StudioBranchActionId> {
    id: K;
    label: string;
    icon: string;
    tooltip: string;
    handler?: (args: ActionHandlerParams[K]) => void;
}

export declare interface StudioActionInProgress {
    id: StudioItemActionId | StudioBranchActionId;
    item?: TreeItem;
}

export declare enum StudioBranchActionId {
    PublishBranch = "publish-branch"
}

export declare interface StudioComponentMeta<Props = unknown> {
    props?: StudioFieldsMeta<Props>;
    slots?: Record<string, StudioSlotMeta>;
}

export declare interface StudioConfig {
    syncEditorAndRoute: boolean;
    showTechnicalMode: boolean;
    editorMode: EditorMode;
    debug: boolean;
    enableAICompletion: boolean;
}

export declare enum StudioFeature {
    Content = "content",
    Media = "media",
    AI = "ai"
}

export declare type StudioFieldsMeta<Value = unknown> = unknown extends Value ? Record<string, StudioPropMeta> : Value extends readonly (infer Item)[] ? StudioFieldsMeta<Item> : Value extends object ? {
    [Key in keyof Value]?: StudioPropMeta<NonNullable<Value[Key]>>;
} : never;

export declare interface StudioHost {
    meta: {
        dev: boolean;
        media?: MediaConfig;
        git?: {
            commit?: {
                messagePrefix?: string;
            };
        };
        ai: {
            enabled: boolean;
            experimental: {
                collectionContext: boolean;
            };
            context: {
                collectionName: string;
                contentFolder: string;
            };
        };
        editor: {
            components: {
                get: () => ComponentMeta[];
                hasNuxtUI: ComputedRef<boolean>;
                getGroups: (fallbackLabel: string) => Array<{
                    label: string;
                    components: ComponentMeta[];
                }>;
            };
            commands: CommandConfig;
            suggestion: SuggestionConfig;
            iconLibraries?: string[];
            highlightTheme: SyntaxHighlightTheme;
            markdown?: {
                contentHeading?: boolean;
            };
        };
        defaultLocale: string;
    };
    on: {
        routeChange: (fn: (to: RouteLocationNormalized, from: RouteLocationNormalized) => void) => void;
        mounted: (fn: () => void) => void;
        beforeUnload: (fn: (event: BeforeUnloadEvent) => void) => void;
        colorModeChange: (fn: (colorMode: 'light' | 'dark') => void) => void;
        manifestUpdate: (fn: (id: string) => void) => void;
        documentUpdate: (fn: (fsPath: string, type: 'remove' | 'update') => void) => void;
        mediaUpdate: (fn: (fsPath: string, type: 'remove' | 'update') => void) => void;
        requestDocumentEdit: (fn: (fsPath: string) => void) => void;
    };
    ui: {
        colorMode: 'light' | 'dark';
        activateStudio: () => void;
        deactivateStudio: () => void;
        expandSidebar: () => void;
        collapseSidebar: () => void;
        updateStyles: () => void;
    };
    repository: Repository;
    document: {
        db: {
            get: (fsPath: string) => Promise<DatabaseItem | undefined>;
            list: () => Promise<DatabaseItem[]>;
            upsert: (fsPath: string, document: DatabaseItem) => Promise<void>;
            create: (fsPath: string, content: string) => Promise<DatabaseItem>;
            delete: (fsPath: string) => Promise<void>;
        };
        utils: {
            areEqual: (document1: DatabaseItem, document2: DatabaseItem) => Promise<boolean>;
            isMatchingContent: (content: string, document: DatabaseItem) => Promise<boolean>;
            pickReservedKeys: (document: DatabaseItem) => DatabaseItem;
            cleanDataKeys: (document: DatabaseItem) => DatabaseItem;
            ensureComarkBody: (document: DatabaseItem) => DatabaseItem;
            detectActives: () => Array<{
                fsPath: string;
                title: string;
            }>;
        };
        generate: {
            documentFromContent: (id: string, content: string, options?: MarkdownParsingOptions) => Promise<DatabaseItem | null>;
            contentFromDocument: (document: DatabaseItem) => Promise<string | null>;
        };
    };
    media: {
        get: (fsPath: string) => Promise<MediaItem>;
        list: () => Promise<MediaItem[]>;
        upsert: (fsPath: string, media: MediaItem) => Promise<void>;
        delete: (fsPath: string) => Promise<void>;
    };
    collection: {
        getByFsPath: (fsPath: string) => CollectionInfo | undefined;
        list: () => CollectionInfo[];
    };
    user: {
        get: () => StudioUser;
    };
    app: {
        getManifestId: () => Promise<string>;
        requestRerender: () => void;
        navigateTo: (path: string) => void;
        getCurrentRoute: () => RouteLocationNormalized;
        registerServiceWorker: () => void;
        unregisterServiceWorker: () => void;
    };
}

export declare enum StudioItemActionId {
    CreateDocumentFolder = "create-document-folder",
    CreateMediaFolder = "create-media-folder",
    CreateDocument = "create-document",
    UploadMedia = "upload-media",
    RevertItem = "revert-item",
    RenameItem = "rename-item",
    DeleteItem = "delete-item",
    DuplicateItem = "duplicate-item",
    RevertAllItems = "revert-all-items"
}

export declare interface StudioLocation {
    active: boolean;
    feature: StudioFeature;
    fsPath: string;
}

export declare interface StudioPropMeta<Value = unknown> extends EditorOptions {
    fields?: StudioFieldsMeta<Value>;
}

export declare interface StudioSlotMeta {
    label?: string;
    description?: string;
}

export declare interface StudioUser {
    providerId?: string;
    accessToken: string;
    name: string;
    avatar?: string;
    email: string;
    provider: GitProviderType | 'google';
}

export declare interface SuggestionConfig {
    /**
     * Maximum number of items shown in the TipTap slash menu without a search query.
     * @default 200
     */
    limit?: number;
}

export declare interface SyntaxHighlightTheme {
    default: string;
    dark?: string;
    light?: string;
}

export declare interface TreeItem {
    name: string;
    fsPath: string;
    type: 'file' | 'directory' | 'root';
    prefix: string | null;
    status?: TreeStatus;
    routePath?: string;
    children?: TreeItem[];
    hide?: boolean;
}

export declare enum TreeStatus {
    Deleted = "deleted",
    Created = "created",
    Updated = "updated",
    Renamed = "renamed",
    Opened = "opened"
}

export declare interface UploadMediaParams {
    parentFsPath: string;
    files: File[];
}

export declare type UseStudioHost = () => StudioHost;

export declare enum VideoFileExtension {
    MP4 = "mp4",
    MOV = "mov",
    AVI = "avi",
    MKV = "mkv",
    WEBM = "webm"
}

export { }


declare global {
    interface Window {
        useStudioHost: UseStudioHost;
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        callout: {
            setCallout: (tag: string, slot?: string) => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        Binding: {
            /**
             * Insert a binding node
             */
            setBinding: (attrs: BindingAttrs) => ReturnType;
            /**
             * Update the current binding node attributes
             */
            updateBinding: (attrs: BindingAttrs) => ReturnType;
            /**
             * Remove current binding node
             */
            unsetBinding: () => ReturnType;
        };
    }
}


declare module '@tiptap/vue-3' {
    interface Commands<ReturnType> {
        videoPicker: {
            insertVideoPicker: () => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        Element: {
            setElement: (tag: string, slot?: string) => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        Frontmatter: {
            handleFrontmatterBackspace: () => ReturnType;
        };
    }
}


declare module '@tiptap/vue-3' {
    interface Commands<ReturnType> {
        imagePicker: {
            insertImagePicker: () => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        InlineElement: {
            /**
             * Toggle a InlineElement
             */
            setInlineElement: (tag: string) => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        SpanStyle: {
            /**
             * Wrap selection (or insert empty) with span-style node
             */
            setSpanStyle: (attributes?: SpanStyleAttrs) => ReturnType;
            /**
             * Update attributes on current span-style node
             */
            updateSpanStyle: (attributes?: SpanStyleAttrs) => ReturnType;
            /**
             * Remove the current span-style node (unwrap content)
             */
            unsetSpanStyle: () => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        Slot: {
            /**
             * Override backspace command
             */
            handleSlotBackspace: () => ReturnType;
            /**
             * Move empty trailing block out of slot on double-Enter.
             */
            exitEmptyTextblockFromSlot: () => ReturnType;
        };
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        completion: {
            /**
             * Trigger AI completion manually
             */
            triggerCompletion: () => ReturnType;
            /**
             * Accept the current completion
             */
            acceptCompletion: () => ReturnType;
            /**
             * Dismiss the current completion
             */
            dismissCompletion: () => ReturnType;
        };
    }
    interface Storage {
        aiCompletion: CompletionStorage;
    }
}


declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        aiTransform: {
            transformSelection: (mode: string, transformFn: () => Promise<string>) => ReturnType;
            acceptTransform: () => ReturnType;
            declineTransform: () => ReturnType;
        };
    }
}
