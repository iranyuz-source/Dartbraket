<?php
// صفحهٔ عمومی رده‌بندی: رندر سمت سرور (مناسب سئو)، فقط خواندنی
declare(strict_types=1);
require __DIR__ . '/lib/common.php';

header("Content-Security-Policy: default-src 'none'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; frame-ancestors 'none'");
function h(mixed $v): string { return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function fa(mixed $v): string { return strtr((string) $v, ['0'=>'۰','1'=>'۱','2'=>'۲','3'=>'۳','4'=>'۴','5'=>'۵','6'=>'۶','7'=>'۷','8'=>'۸','9'=>'۹']); }

$league = null; $ranking = []; $leagues = []; $title = 'رده‌بندی لیگ دارت'; $error = '';
try {
    $id = filter_input(INPUT_GET, 'league', FILTER_VALIDATE_INT);
    if ($id) {
        $league = query('SELECT * FROM leagues WHERE id = ? AND is_public = 1', [$id])->fetch() ?: null;
        if ($league) { $ranking = league_ranking($league); $title = 'رده‌بندی ' . $league['name']; }
        else { http_response_code(404); $error = 'لیگ پیدا نشد.'; }
    } else {
        $leagues = query('SELECT id, name FROM leagues WHERE is_public = 1 ORDER BY id DESC')->fetchAll();
    }
} catch (Throwable $e) {
    error_log('darts: ' . $e); http_response_code(500); $error = 'در حال حاضر نمایش ممکن نیست.';
}
?>
<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= h($title) ?></title>
<meta name="description" content="<?= h($title) ?>: امتیاز مراحل، برد و باخت و تفاضل لگ بازیکنان دارت">
<?php if ($error): ?><meta name="robots" content="noindex"><?php endif ?>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;800&amp;display=swap">
<link rel="stylesheet" href="assets/style.css">
</head>
<body><main class="wrap">
<header><h1><?= h($title) ?></h1></header>
<?php if ($error): ?><p class="warn"><?= h($error) ?></p>
<?php elseif (!$league): ?>
<ul><?php foreach ($leagues as $l): ?><li><a href="standings.php?league=<?= (int) $l['id'] ?>"><?= h($l['name']) ?></a></li><?php endforeach ?></ul>
<?php if (!$leagues): ?><p>هنوز لیگی ثبت نشده است.</p><?php endif ?>
<?php else: ?>
<p class="note">ترتیب: امتیاز، برد، تفاضل لگ، لگ برده، بهترین رتبه، رتبهٔ آخرین مرحله.<?= $league['best_of'] > 0 ? ' امتیاز از بهترین ' . fa($league['best_of']) . ' مرحله.' : '' ?></p>
<div class="scroll"><table class="final">
<thead><tr><th>رتبه</th><th class="nm">بازیکن</th>
<?php for ($i = 1; $i <= $league['stage_count']; $i++): ?><th>مرحله <?= fa($i) ?></th><?php endfor ?>
<th>امتیاز</th><th>بازی</th><th>برد</th><th>باخت</th><th>تفاضل</th><th>لگ برده</th><th>۱۸۰</th></tr></thead>
<tbody>
<?php foreach ($ranking as $p): ?>
<tr class="r<?= (int) $p['rank'] ?>"><td><b><?= fa($p['rank']) ?></b></td><td class="nm"><?= h($p['name']) ?></td>
<?php for ($i = 1; $i <= $league['stage_count']; $i++): $s = $p['stages'][$i] ?? null; ?><td><?= $s ? fa($s['points']) . ' <small>(رتبه ' . fa($s['rank']) . ')</small>' : '–' ?></td><?php endfor ?>
<td><b><?= fa($p['points']) ?></b></td><td><?= fa($p['played']) ?></td><td><?= fa($p['won']) ?></td><td><?= fa($p['lost']) ?></td><td><bdi dir="ltr"><?= fa(($p['diff'] > 0 ? '+' : '') . $p['diff']) ?></bdi></td><td><?= fa($p['lf']) ?></td><td><?= fa($p['h180']) ?></td></tr>
<?php endforeach ?>
</tbody></table></div>
<?php if (!$ranking): ?><p>هنوز هیچ مرحله‌ای به پایان نرسیده است.</p><?php endif ?>
<p><a href="standings.php">همهٔ لیگ‌ها</a></p>
<?php endif ?>
</main></body></html>
