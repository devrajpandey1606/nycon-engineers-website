<?php
/**
 * NYCON ENGINEERS — ENTERPRISE PHP REST API BACKEND (INFINITYFREE / APACHE)
 * Domain: nyconengineers.my-board.org
 * Motto: "Service Before Self"
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Token');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$dataDir = __DIR__ . '/data';
if (!file_exists($dataDir)) {
    mkdir($dataDir, 0777, true);
}

$dataFile   = $dataDir . '/queries.json';
$adminsFile = $dataDir . '/admins.json';
$passesFile = $dataDir . '/access_passes.json';
$fleetFile  = $dataDir . '/fleet.json';
$auditFile  = $dataDir . '/audit_log.json';

foreach ([$dataFile, $adminsFile, $passesFile, $fleetFile, $auditFile] as $f) {
    if (!file_exists($f)) file_put_contents($f, '[]');
}

function getJsonData($file) {
    if (!file_exists($file)) return [];
    $raw = file_get_contents($file);
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function saveJsonData($file, $data) {
    return file_put_contents($file, json_encode(array_values($data), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function addAuditEntry($auditFile, $actor, $role, $category, $action, $target) {
    $logs = getJsonData($auditFile);
    array_unshift($logs, [
        'id'        => 'AUD-' . mt_rand(1000, 9999),
        'timestamp' => date('c'),
        'actor'     => $actor ?: 'Admin Desk',
        'role'      => $role ?: 'Admin',
        'category'  => $category ?: 'SYSTEM',
        'action'    => $action ?: '',
        'target'    => $target ?: ''
    ]);
    if (count($logs) > 120) {
        $logs = array_slice($logs, 0, 120);
    }
    saveJsonData($auditFile, $logs);
}

$allPerms = [
    "queries:view", "queries:edit", "queries:delete", "queries:reply",
    "telemetry:view", "telemetry:control", "access:manage", "export:csv"
];

$endpoint = isset($_GET['endpoint']) ? trim($_GET['endpoint'], '/') : '';
if (empty($endpoint)) {
    $uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if (strpos($uri, 'api.php') === false && strpos($uri, '/api/') !== false) {
        $parts = explode('/api/', $uri);
        $endpoint = end($parts);
    }
}

$method = $_SERVER['REQUEST_METHOD'];
$bodyRaw = file_get_contents('php://input');
$body = json_decode($bodyRaw, true) ?: [];

switch ($endpoint) {
    case 'health':
        echo json_encode([
            'status'        => 'online',
            'server'        => 'Nycon Engineers InfinityFree PHP Core',
            'motto'         => 'Service Before Self',
            'domain'        => 'nyconengineers.my-board.org',
            'timestamp'     => date('c'),
            'activeQueries' => count(getJsonData($dataFile)),
            'activeAdmins'  => count(getJsonData($adminsFile)),
            'activePasses'  => count(getJsonData($passesFile)),
            'fleetUnits'    => count(getJsonData($fleetFile))
        ]);
        break;

    case 'admin/login':
    case 'login':
        $u = isset($body['username']) ? trim($body['username']) : '';
        $p = isset($body['password']) ? trim($body['password']) : '';
        $admins = getJsonData($adminsFile);
        $matched = null;
        foreach ($admins as $a) {
            if ((strcasecmp($a['username'], $u) === 0 || strcasecmp($a['name'], $u) === 0) && $a['password'] === $p) {
                $matched = $a;
                break;
            }
        }
        $rootPass = getenv('NYCON_ADMIN_PASSWORD');
        $isRoot = ($rootPass !== false && $rootPass !== '' && strcasecmp($u, 'admin') === 0 && hash_equals($rootPass, $p));

        if ($matched || $isRoot) {
            $role    = $matched ? $matched['role'] : 'Super Administrator';
            $name    = $matched ? $matched['name'] : 'Nycon Master Administrator';
            $uname   = $matched ? $matched['username'] : 'admin';
            $perms   = ($matched && !empty($matched['permissions'])) ? $matched['permissions'] : $allPerms;
            $station = $matched ? $matched['station'] : 'Nycon Central Core Matrix';

            addAuditEntry($auditFile, $name, $role, 'SECURITY', 'Authenticated into Admin Command Core', $uname);

            echo json_encode([
                'success'     => true,
                'token'       => 'NYC_TOKEN_' . time(),
                'operator'    => $name,
                'username'    => $uname,
                'role'        => $role,
                'permissions' => $perms,
                'station'     => $station,
                'domain'      => 'nyconengineers.my-board.org'
            ]);
        } else {
            http_response_code(401);
            echo json_encode(['success' => false, 'message' => 'Access Denied: Invalid Admin ID or Password.']);
        }
        break;

    case 'admins/switch':
        $targetUser = strtolower(trim($body['username'] ?? ''));
        $matched = null;
        foreach (getJsonData($adminsFile) as $a) {
            if (strtolower($a['username']) === $targetUser) {
                $matched = $a;
                break;
            }
        }
        if ($matched) {
            addAuditEntry($auditFile, 'Access Manager', 'Super Administrator', 'SECURITY', "Switched test session to account {$matched['username']}", $matched['id']);
            echo json_encode([
                'success'     => true,
                'token'       => 'NYC_SWITCH_' . time(),
                'operator'    => $matched['name'],
                'username'    => $matched['username'],
                'role'        => $matched['role'],
                'permissions' => $matched['permissions'] ?? $allPerms,
                'station'     => $matched['station'] ?? 'Central Desk'
            ]);
        } else {
            http_response_code(404);
            echo json_encode(['success' => false, 'message' => 'Admin account not found.']);
        }
        break;

    case 'passes/verify':
        $targetKey = isset($body['passkey']) ? trim($body['passkey']) : '';
        $matched = null;
        foreach (getJsonData($passesFile) as $pItem) {
            if ($pItem['passkey'] === $targetKey || $pItem['id'] === $targetKey) {
                $matched = $pItem;
                break;
            }
        }
        if (!$matched) {
            http_response_code(404);
            echo json_encode(['success' => false, 'message' => 'Invalid Access Pass token.']);
        } elseif ($matched['status'] === 'Revoked') {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => 'This Access Pass has been revoked.']);
        } elseif (!empty($matched['expiresAt']) && strtotime($matched['expiresAt']) < time()) {
            http_response_code(410);
            echo json_encode(['success' => false, 'message' => 'This Access Pass has expired.']);
        } else {
            addAuditEntry($auditFile, $matched['name'], $matched['role'], 'SECURITY', "Authenticated via magic access pass {$matched['id']}", $matched['id']);
            echo json_encode([
                'success'     => true,
                'token'       => 'NYC_PASS_TOKEN_' . time(),
                'pass'        => $matched,
                'operator'    => $matched['name'],
                'role'        => $matched['role'],
                'permissions' => $matched['permissions'],
                'station'     => 'Delegated Terminal'
            ]);
        }
        break;

    case 'admins':
        $admins = getJsonData($adminsFile);
        if ($method === 'GET') {
            $safeList = array_map(function($a) {
                return [
                    'id'          => $a['id'],
                    'name'        => $a['name'],
                    'username'    => $a['username'],
                    'password'    => '••••••••',
                    'role'        => $a['role'],
                    'permissions' => $a['permissions'],
                    'station'     => $a['station'],
                    'createdAt'   => $a['createdAt']
                ];
            }, $admins);
            echo json_encode($safeList);
        } elseif ($method === 'POST') {
            $cleanUser = strtolower(trim($body['username'] ?? ''));
            $exists = false;
            foreach ($admins as $a) {
                if (strtolower($a['username']) === $cleanUser) { $exists = true; break; }
            }
            if ($exists) {
                http_response_code(409);
                echo json_encode(['success' => false, 'message' => 'Admin ID already exists.']);
            } else {
                $roleStr = $body['role'] ?? 'Dispatch & Triage Admin';
                $newAdmin = [
                    'id'          => 'ADM-' . mt_rand(100, 999),
                    'name'        => !empty($body['name']) ? $body['name'] : 'Admin ' . $cleanUser,
                    'username'    => $cleanUser,
                    'password'    => $body['password'] ?? '',
                    'role'        => $roleStr,
                    'permissions' => !empty($body['permissions']) ? $body['permissions'] : ["queries:view","queries:edit","queries:reply","telemetry:view"],
                    'station'     => !empty($body['station']) ? $body['station'] : 'Regional Desk',
                    'createdAt'   => date('c')
                ];
                $admins[] = $newAdmin;
                saveJsonData($adminsFile, $admins);
                addAuditEntry($auditFile, 'Access Manager', 'Super Administrator', 'SECURITY', "Provisioned admin account '$cleanUser' ($roleStr)", $newAdmin['id']);
                $newAdmin['password'] = '••••••••';
                http_response_code(201);
                echo json_encode(['success' => true, 'admin' => $newAdmin]);
            }
        } elseif ($method === 'DELETE') {
            $cleanUser = strtolower(trim($body['username'] ?? ''));
            if ($cleanUser === 'admin') {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => 'Cannot delete primary root admin.']);
            } else {
                $filtered = array_filter($admins, function($a) use ($cleanUser) {
                    return strtolower($a['username']) !== $cleanUser;
                });
                saveJsonData($adminsFile, $filtered);
                addAuditEntry($auditFile, 'Access Manager', 'Super Administrator', 'SECURITY', "Removed admin account '$cleanUser'", $cleanUser);
                echo json_encode(['success' => true, 'message' => 'Admin account deleted.']);
            }
        }
        break;

    case 'passes':
        $passes = getJsonData($passesFile);
        if ($method === 'GET') {
            echo json_encode($passes);
        } elseif ($method === 'POST') {
            $rand = substr(str_shuffle("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"), 0, 6);
            $duration = isset($body['durationHours']) ? (int)$body['durationHours'] : 24;
            $exp = ($duration === 0) ? date('c', strtotime('+5 years')) : date('c', time() + ($duration * 3600));
            $roleStr = !empty($body['role']) ? $body['role'] : 'Dispatch & Triage Admin';
            $newPass = [
                'id'          => 'PASS-' . mt_rand(1000, 9999),
                'passkey'     => 'NYC-PASS-' . $rand . '-' . mt_rand(100, 999),
                'name'        => !empty($body['name']) ? $body['name'] : 'Admin ' . $rand,
                'role'        => $roleStr,
                'permissions' => !empty($body['permissions']) ? $body['permissions'] : ["queries:view","queries:edit","queries:reply","telemetry:view","export:csv"],
                'createdAt'   => date('c'),
                'expiresAt'   => $exp,
                'status'      => 'Active',
                'notes'       => !empty($body['notes']) ? $body['notes'] : 'Delegated access pass'
            ];
            array_unshift($passes, $newPass);
            saveJsonData($passesFile, $passes);
            addAuditEntry($auditFile, 'Access Manager', 'Super Administrator', 'SECURITY', "Issued magic pass {$newPass['id']} for {$newPass['name']}", $newPass['id']);
            http_response_code(201);
            echo json_encode(['success' => true, 'pass' => $newPass]);
        } elseif ($method === 'PATCH' || $method === 'PUT') {
            $targetId = $body['id'] ?? '';
            $found = false;
            $newStatus = '';
            foreach ($passes as &$pItem) {
                if ($pItem['id'] === $targetId || $pItem['passkey'] === $targetId) {
                    $pItem['status'] = ($pItem['status'] === 'Revoked') ? 'Active' : 'Revoked';
                    $newStatus = $pItem['status'];
                    $found = true;
                    break;
                }
            }
            if ($found) {
                saveJsonData($passesFile, $passes);
                addAuditEntry($auditFile, 'Access Manager', 'Super Administrator', 'SECURITY', "Changed pass $targetId status to $newStatus", $targetId);
                echo json_encode(['success' => true, 'status' => $newStatus]);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Pass not found']);
            }
        } elseif ($method === 'DELETE') {
            $targetId = $body['id'] ?? '';
            $filtered = array_filter($passes, function($p) use ($targetId) {
                return $p['id'] !== $targetId && $p['passkey'] !== $targetId;
            });
            saveJsonData($passesFile, $filtered);
            addAuditEntry($auditFile, 'Access Manager', 'Super Administrator', 'SECURITY', "Deleted magic pass $targetId", $targetId);
            echo json_encode(['success' => true, 'message' => 'Pass deleted']);
        }
        break;

    case 'queries/track':
        $targetId = strtoupper(trim($_GET['id'] ?? ($body['id'] ?? '')));
        $found = null;
        foreach (getJsonData($dataFile) as $q) {
            if (strtoupper($q['id'] ?? '') === $targetId) { $found = $q; break; }
        }
        if ($found) {
            echo json_encode([
                'success' => true,
                'ticket' => [
                    'id'              => $found['id'],
                    'timestamp'       => $found['timestamp'],
                    'company'         => $found['company'] ?? '',
                    'buildingType'    => $found['buildingType'] ?? '',
                    'elevatorType'    => $found['elevatorType'] ?? '',
                    'serviceType'     => $found['serviceType'] ?? '',
                    'floors'          => $found['floors'] ?? 1,
                    'capacity'        => $found['capacity'] ?? '',
                    'speed'           => $found['speed'] ?? '',
                    'urgency'         => $found['urgency'] ?? 'Medium',
                    'estimatedBudget' => $found['estimatedBudget'] ?? 'TBD',
                    'status'          => $found['status'] ?? 'New',
                    'adminReply'      => $found['operatorReply'] ?? ''
                ]
            ]);
        } else {
            http_response_code(404);
            echo json_encode(['success' => false, 'message' => "No inquiry found matching ticket ID '$targetId'."]);
        }
        break;

    case 'queries':
        $all = getJsonData($dataFile);
        if ($method === 'GET') {
            echo json_encode($all);
        } elseif ($method === 'POST') {
            $newId = (!empty($body['id']) && strpos($body['id'], 'NYC-') === 0) ? $body['id'] : 'NYC-' . mt_rand(10000, 99999);
            $entry = [
                'id'              => $newId,
                'timestamp'       => date('c'),
                'customerName'    => !empty($body['customerName']) ? $body['customerName'] : 'Anonymous Client',
                'email'           => !empty($body['email']) ? $body['email'] : '',
                'phone'           => !empty($body['phone']) ? $body['phone'] : '',
                'company'         => !empty($body['company']) ? $body['company'] : 'Private Project',
                'buildingType'    => !empty($body['buildingType']) ? $body['buildingType'] : 'Commercial',
                'elevatorType'    => !empty($body['elevatorType']) ? $body['elevatorType'] : 'Nycon Ocean-X',
                'floors'          => !empty($body['floors']) ? (int)$body['floors'] : 10,
                'capacity'        => !empty($body['capacity']) ? $body['capacity'] : 'Standard',
                'speed'           => !empty($body['speed']) ? $body['speed'] : '2.5 m/s',
                'urgency'         => !empty($body['urgency']) ? $body['urgency'] : 'Medium',
                'serviceType'     => !empty($body['serviceType']) ? $body['serviceType'] : 'New Installation',
                'estimatedBudget' => !empty($body['estimatedBudget']) ? $body['estimatedBudget'] : 'TBD',
                'message'         => !empty($body['message']) ? $body['message'] : '',
                'status'          => 'New',
                'operatorNotes'   => 'Received via Nycon portal.',
                'operatorReply'   => ''
            ];
            array_unshift($all, $entry);
            saveJsonData($dataFile, $all);
            addAuditEntry($auditFile, $entry['customerName'], 'Client Submission', 'INQUIRY', "Submitted {$entry['elevatorType']} inquiry ({$entry['urgency']})", $newId);
            http_response_code(201);
            echo json_encode(['success' => true, 'message' => 'Query submitted', 'query' => $entry]);
        } elseif ($method === 'PATCH' || $method === 'PUT') {
            $id = $body['id'] ?? '';
            $found = false;
            foreach ($all as &$q) {
                if ($q['id'] === $id) {
                    if (isset($body['status'])) $q['status'] = $body['status'];
                    if (isset($body['operatorNotes'])) $q['operatorNotes'] = $body['operatorNotes'];
                    if (isset($body['operatorReply'])) $q['operatorReply'] = $body['operatorReply'];
                    $found = true;
                    break;
                }
            }
            if ($found) {
                saveJsonData($dataFile, $all);
                addAuditEntry($auditFile, $body['actor'] ?? 'Admin Desk', $body['actorRole'] ?? 'Admin', 'DISPATCH', "Updated ticket $id status to '" . ($body['status'] ?? '') . "'", $id);
                echo json_encode(['success' => true, 'message' => 'Query updated']);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Query not found']);
            }
        } elseif ($method === 'DELETE') {
            $id = $body['id'] ?? '';
            $filtered = array_filter($all, function($q) use ($id) { return $q['id'] !== $id; });
            saveJsonData($dataFile, $filtered);
            addAuditEntry($auditFile, 'Admin Desk', 'Super Administrator', 'DISPATCH', "Deleted inquiry ticket $id", $id);
            echo json_encode(['success' => true, 'message' => 'Query deleted']);
        }
        break;

    case 'fleet':
        $fleet = getJsonData($fleetFile);
        if ($method === 'GET') {
            echo json_encode($fleet);
        } elseif ($method === 'PATCH' || $method === 'PUT') {
            $unitId = $body['id'] ?? '';
            $foundUnit = null;
            foreach ($fleet as &$u) {
                if ($u['id'] === $unitId) {
                    foreach (['status','safetyState','alertFlag','assignedTech','techEta','position'] as $field) {
                        if (array_key_exists($field, $body)) $u[$field] = $body[$field];
                    }
                    if (array_key_exists('speed', $body)) $u['speed'] = (float)$body['speed'];
                    $foundUnit = $u;
                    break;
                }
            }
            if ($foundUnit) {
                saveJsonData($fleetFile, $fleet);
                addAuditEntry($auditFile, $body['actor'] ?? 'Fleet Engineer', $body['actorRole'] ?? 'Telemetry Admin', 'TELEMETRY', $body['actionNote'] ?? "Set $unitId to {$foundUnit['status']}", $unitId);
                echo json_encode(['success' => true, 'unit' => $foundUnit]);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Fleet unit not found']);
            }
        }
        break;

    case 'audit':
        if ($method === 'GET') {
            echo json_encode(getJsonData($auditFile));
        } elseif ($method === 'POST') {
            addAuditEntry($auditFile, $body['actor'] ?? '', $body['role'] ?? '', $body['category'] ?? 'SYSTEM', $body['action'] ?? '', $body['target'] ?? '');
            echo json_encode(['success' => true]);
        }
        break;

    case 'stats':
        $queries = getJsonData($dataFile);
        $fleet = getJsonData($fleetFile);
        $regen = 0.0;
        foreach ($fleet as $u) { $regen += (float)($u['regenKwh'] ?? 0); }
        echo json_encode([
            'totalQueries'           => count($queries),
            'newQueries'             => count(array_filter($queries, function($q) { return ($q['status'] ?? '') === 'New'; })),
            'urgentQueries'          => count(array_filter($queries, function($q) { $u = $q['urgency'] ?? ''; return $u === 'Emergency' || $u === 'High'; })),
            'quotedQueries'          => count(array_filter($queries, function($q) { return ($q['status'] ?? '') === 'Quoted'; })),
            'scheduledQueries'       => count(array_filter($queries, function($q) { return ($q['status'] ?? '') === 'Scheduled'; })),
            'fleetStatus'            => '99.98% Operational',
            'activeTractionUnits'    => 1420,
            'activeHolds'            => count(array_filter($fleet, function($u) { return ($u['status'] ?? '') === 'SERVICE HOLD'; })),
            'regenKwhToday'          => round($regen, 1),
            'averageResponseMinutes' => 4.2,
            'activeAdmins'           => count(getJsonData($adminsFile)),
            'activePasses'           => count(getJsonData($passesFile))
        ]);
        break;

    default:
        http_response_code(404);
        echo json_encode(['error' => 'API endpoint not recognized', 'endpoint' => $endpoint]);
        break;
}
