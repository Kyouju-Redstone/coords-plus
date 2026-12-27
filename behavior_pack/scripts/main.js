import {
	world,
	system,
	CommandPermissionLevel,
	CustomCommandStatus,
} from "@minecraft/server";
import { CustomForm, ObservableString } from "@minecraft/server-ui";

const DIGITS = 1;	// 小数点以下の桁数
const INTERVAL = 1;	// 表示の更新間隔(tick)

const FACINGS = [
	"SOUTH (Positive Z)",	// yaw =   0
	"WEST (Negative X)",	// yaw =  90
	"NORTH (Negative Z)",	// yaw = 180
	"EAST (Positive X)",	// yaw = -90
];

function getFacing(yaw) {
	return FACINGS[(Math.round(yaw / 90) + 4) % 4];
}

function read(player) {
	const { x, y, z } = player.location; // 足元の座標
	const rotation = player.getRotation();
	return {
		x: x.toFixed(DIGITS),
		y: y.toFixed(DIGITS),
		z: z.toFixed(DIGITS),
		pitch: rotation.x.toFixed(DIGITS),
		yaw: rotation.y.toFixed(DIGITS),
		facing: getFacing(rotation.y),
	};
}

system.runInterval(() => {
	// 設定から表示する項目を取得する
	const settings = world.getPackSettings();
	const showPosition = settings["coords_plus:show_position"] !== false;
	const showRotation = settings["coords_plus:show_rotation"] !== false;
	const showFacing   = settings["coords_plus:show_facing"]   !== false;
	const options = { fadeInDuration: 0, stayDuration: 2, fadeOutDuration: 0 };

	for (const player of world.getAllPlayers()) {
		const p = read(player);
		const lines = [];
		if (showPosition) {
			lines.push(`x: ${p.x}  y: ${p.y}  z: ${p.z}`);
		}
		if (showRotation) {
			lines.push(`yaw: ${p.yaw}  pitch: ${p.pitch}`);
		}
		if (showFacing) {
			lines.push(`facing: ${p.facing}`);
		}
		// すべてオフなら "coords_plus:" のみになり表示されない
		player.onScreenDisplay.setTitle(`coords_plus:${lines.join("\n")}`, options);
	}
}, INTERVAL);

async function showCopyForm(player) {
	const p = read(player); // UIを開いた瞬間の値を取得
	const fields = [
		["coords_plus.field.position", `${p.x} ${p.y} ${p.z}`],
		["coords_plus.field.rotation", `${p.yaw} ${p.pitch}`],
		["coords_plus.field.tp", `/tp @s ${p.x} ${p.y} ${p.z} ${p.yaw} ${p.pitch}`],
	];
	const form = new CustomForm(player, { translate: "coords_plus.form.title" });
	for (const [key, value] of fields) {
		const text = new ObservableString(value, { clientWritable: true });
		form.textField({ translate: key }, text);
	}
	form.closeButton();

	// チャット画面が閉じるまで開き直す(最大約5秒)
	for (let i = 0; i < 20; i++) {
		const reason = await form.show();
		if (reason !== "UserBusy") {
			return;
		}
		await system.waitTicks(5);
	}
}

system.beforeEvents.startup.subscribe((event) => {
	// コマンドを登録する
	event.customCommandRegistry.registerCommand(
		{
			name: "coords_plus:poscopy",
			description: "coords_plus.command.copy",
			permissionLevel: CommandPermissionLevel.Any,
			cheatsRequired: false,
		},
		(origin) => {
			const player = origin.sourceEntity;
			if (player?.typeId !== "minecraft:player") {
				return { status: CustomCommandStatus.Failure };
			}
			system.run(() => {
				showCopyForm(player);
			});
			return { status: CustomCommandStatus.Success };
		},
	);
});

// スニークしながらコンパスを使っても開く
world.afterEvents.itemUse.subscribe((event) => {
	if (
		event.itemStack.typeId === "minecraft:compass" &&
		event.source.isSneaking
	) {
		showCopyForm(event.source);
	}
});
