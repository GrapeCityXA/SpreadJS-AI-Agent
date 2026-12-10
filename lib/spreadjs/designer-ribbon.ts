/**
 * Designer 功能区裁剪。
 *
 * 本项目不提供数据源与数据驱动型工作表（集算表 / 甘特表 / 报表），
 * 对应的入口也从功能区去掉，避免用户点进去后无处可去。
 */

/** 数据 > 数据绑定 > 数据源 */
const REMOVED_COMMANDS = new Set(["insertDataManager"]);

/** 插入 > 表 分组只包含这三个命令，整组移除 */
const REMOVED_GROUP_COMMANDS = new Set([
	"insertTableSheet",
	"insertGanttSheet",
	"insertReportSheet",
]);

interface RibbonConfigLike {
	ribbon?: unknown;
}

interface CommandGroupNode {
	commands?: unknown;
	command?: unknown;
	children?: unknown;
	[key: string]: unknown;
}

/** 收集一个节点下出现过的所有命令名 */
function collectCommands(node: unknown, acc: string[] = []): string[] {
	if (Array.isArray(node)) {
		for (const item of node) collectCommands(item, acc);
		return acc;
	}
	if (!node || typeof node !== "object") return acc;

	const record = node as CommandGroupNode;
	if (Array.isArray(record.commands)) {
		for (const command of record.commands) {
			if (typeof command === "string") acc.push(command);
		}
	}
	if (typeof record.command === "string") acc.push(record.command);
	if (record.children) collectCommands(record.children, acc);
	return acc;
}

/**
 * 递归移除命令，并清掉因此变空的容器。
 * 返回 null 表示该节点应当整体丢弃。
 */
function pruneNode<T>(node: T): T | null {
	if (Array.isArray(node)) {
		const next = node
			.map((item) => pruneNode(item))
			.filter((item): item is NonNullable<typeof item> => item !== null);
		return next as unknown as T;
	}
	if (!node || typeof node !== "object") return node;

	const record = { ...(node as Record<string, unknown>) };

	if (Array.isArray(record.commands)) {
		const original = record.commands;
		const commands = original.filter(
			(command) => !(typeof command === "string" && REMOVED_COMMANDS.has(command)),
		);
		if (commands.length === 0 && original.length > 0) return null;
		record.commands = commands;
	}

	if (typeof record.command === "string" && REMOVED_COMMANDS.has(record.command)) {
		return null;
	}

	if (Array.isArray(record.children)) {
		const original = record.children;
		const children = pruneNode(original);
		if (Array.isArray(children) && children.length === 0 && original.length > 0) {
			return null;
		}
		record.children = children;
	}

	return record as T;
}

/**
 * 判断一个按钮组是否只承载了被移除的命令（如插入页的“表”分组）。
 * 只认命令列表，不认显示文本——文本会随语言包变化。
 */
function isRemovedGroup(group: unknown): boolean {
	const commands = collectCommands((group as { commandGroup?: unknown })?.commandGroup);
	if (commands.length === 0) return false;
	return commands.every((command) => REMOVED_GROUP_COMMANDS.has(command));
}

function pruneButtonGroup(group: unknown): unknown {
	if (!group || typeof group !== "object") return group;
	if (isRemovedGroup(group)) return null;

	const record = group as Record<string, unknown> & { commandGroup?: unknown };
	if (!record.commandGroup) return record;
	return { ...record, commandGroup: pruneNode(record.commandGroup) };
}

function pruneTab(tab: unknown): unknown {
	if (!tab || typeof tab !== "object") return tab;

	const record = tab as Record<string, unknown> & { buttonGroups?: unknown };
	if (!Array.isArray(record.buttonGroups)) return record;

	const buttonGroups = record.buttonGroups
		.map((group) => pruneButtonGroup(group))
		.filter((group) => group !== null);

	return { ...record, buttonGroups };
}

/** 返回移除了“数据源”与“表”分组的功能区配置；原配置不被修改 */
export function withUnsupportedRibbonItemsRemoved<T extends RibbonConfigLike>(config: T): T {
	if (!Array.isArray(config.ribbon)) return config;

	const ribbon = config.ribbon.map((tab) => pruneTab(tab)).filter((tab) => tab !== null);
	return { ...config, ribbon };
}
