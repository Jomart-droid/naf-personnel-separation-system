"""Reports API routes."""
from fastapi import APIRouter
from app.core import *

router = APIRouter()


# Phase 18A report helpers. These live here because this module imports shared core helpers with `from app.core import *`;
# keeping local definitions prevents NameError crashes when report routes are loaded independently.
def labelize_backend(k: str) -> str:
    out = ''
    for ch in str(k or ''):
        if ch.isupper():
            out += ' '
        out += ch
    return (out[:1].upper() + out[1:]).strip() or 'Field'

def _safe_report_date(value):
    try:
        if isinstance(value, datetime):
            return value
        if value:
            return datetime.fromisoformat(str(value).replace('Z', ''))
    except Exception:
        return None
    return None

def _report_bucket_increment(bucket: dict, key: str):
    key = str(key or 'Not specified').strip() or 'Not specified'
    bucket[key] = bucket.get(key, 0) + 1

def build_report_summary(rows: list, db: Session):
    status_counts = {}; pmg_counts = {}; pag_counts = {}; pig_counts = {}; form9b_counts = {}; unit_counts = {}; pickup_counts = {}; monthly_counts = {}; category_counts = {}
    pending_items = []
    for row in rows:
        item = build_application(row, db) or {}
        _report_bucket_increment(status_counts, item.get('status'))
        _report_bucket_increment(pmg_counts, item.get('pmgStatus'))
        _report_bucket_increment(pag_counts, item.get('pagStatus'))
        _report_bucket_increment(pig_counts, item.get('pigStatus'))
        _report_bucket_increment(form9b_counts, item.get('form9bStatus'))
        _report_bucket_increment(unit_counts, item.get('lastUnit') or item.get('unit'))
        _report_bucket_increment(pickup_counts, item.get('certificateCollectionLocation'))
        _report_bucket_increment(category_counts, item.get('personnelType') or item.get('category') or 'Applicant')
        created = _safe_report_date(getattr(row, 'created_at', None))
        _report_bucket_increment(monthly_counts, created.strftime('%Y-%m') if created else 'Unknown month')
        if item.get('status') not in ('Completed', 'Archived') and len(pending_items) < 15:
            pending_items.append({
                'id': item.get('id'),
                'fullName': item.get('fullName'),
                'serviceNo': item.get('serviceNo'),
                'unit': item.get('lastUnit') or item.get('unit'),
                'pmgStatus': item.get('pmgStatus'),
                'pagStatus': item.get('pagStatus'),
                'pigStatus': item.get('pigStatus'),
                'form9bStatus': item.get('form9bStatus'),
            })
    total = len(rows)
    completed = sum(1 for r in rows if getattr(r, 'completed_at', None))
    archived = sum(1 for r in rows if getattr(r, 'archived_at', None))
    rejected = sum(1 for r in rows if str(getattr(r, 'status', '') or '').lower().startswith('rejected'))
    pending = max(total - completed - archived - rejected, 0)
    return {
        'generatedAt': datetime.utcnow().isoformat(),
        'totals': {'all': total, 'pending': pending, 'completed': completed, 'archived': archived, 'rejected': rejected},
        'statusCounts': status_counts, 'pmgCounts': pmg_counts, 'pagCounts': pag_counts, 'pigCounts': pig_counts,
        'form9bCounts': form9b_counts,
        'unitCounts': dict(sorted(unit_counts.items(), key=lambda kv: kv[1], reverse=True)[:20]),
        'pickupCounts': pickup_counts,
        'monthlyCounts': dict(sorted(monthly_counts.items())),
        'categoryCounts': category_counts,
        'pendingItems': pending_items,
    }


@router.get('/api/admin/reports/summary')
def reports_summary(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows = db.query(Application).order_by(Application.created_at.desc()).all()
    audit(db, staff.role, staff.display_name, 'Viewed command report summary', 'report', None, f'{len(rows)} records')
    db.commit()
    return build_report_summary(rows, db)

@router.get('/api/admin/reports/monthly.csv')
def monthly_report_csv(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows = db.query(Application).order_by(Application.created_at.asc()).all()
    summary = build_report_summary(rows, db)
    buf = StringIO(); writer = csv.writer(buf); writer.writerow(['Month', 'Applications'])
    for month, count in summary['monthlyCounts'].items(): writer.writerow([month, count])
    audit(db, staff.role, staff.display_name, 'Exported monthly retirement report CSV', 'report', None, f'{len(rows)} records')
    db.commit()
    return Response(content=buf.getvalue(), media_type='text/csv', headers={'Content-Disposition': 'attachment; filename=naf_monthly_retirement_report.csv'})

@router.get('/api/admin/reports/unit.csv')
def unit_report_csv(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows = db.query(Application).order_by(Application.created_at.asc()).all()
    summary = build_report_summary(rows, db)
    buf = StringIO(); writer = csv.writer(buf); writer.writerow(['Unit/Base', 'Applications'])
    for unit, count in summary['unitCounts'].items(): writer.writerow([unit, count])
    audit(db, staff.role, staff.display_name, 'Exported unit/base retirement report CSV', 'report', None, f'{len(rows)} records')
    db.commit()
    return Response(content=buf.getvalue(), media_type='text/csv', headers={'Content-Disposition': 'attachment; filename=naf_unit_retirement_report.csv'})

@router.get('/api/admin/reports/command-report.html')
def command_report_html(token: Optional[str] = None, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    # This route supports both normal Authorization header and token query for opening a printable report in a new browser tab.
    staff = None
    raw_token = token or ''
    if authorization and authorization.startswith('Bearer '): raw_token = authorization.replace('Bearer ', '').strip()
    if raw_token: staff = db.query(StaffUser).filter(StaffUser.auth_token == raw_token).first()
    if not staff: raise HTTPException(status_code=401, detail='Staff authentication required')
    require_pmg_admin(staff)
    rows = db.query(Application).order_by(Application.created_at.desc()).all(); summary = build_report_summary(rows, db)
    def table(title, data):
        body = ''.join(f'<tr><td>{esc(k)}</td><td>{esc(v)}</td></tr>' for k, v in data.items()) or '<tr><td colspan="2">No data</td></tr>'
        return f'<h2>{esc(title)}</h2><table><tr><th>Category</th><th>Total</th></tr>{body}</table>'
    pending = ''.join(f"<tr><td>{esc(x.get('fullName'))}</td><td>{esc(x.get('serviceNo'))}</td><td>{esc(x.get('unit'))}</td><td>{esc(x.get('pmgStatus'))}</td><td>{esc(x.get('pagStatus'))}</td><td>{esc(x.get('pigStatus'))}</td></tr>" for x in summary['pendingItems']) or '<tr><td colspan="6">No pending cases</td></tr>'
    html = f"""<!doctype html><html><head><meta charset='utf-8'><title>PMG Command Report</title><style>body{{font-family:Arial,sans-serif;background:#eef2f7;color:#0f172a;padding:28px}}.page{{max-width:1000px;margin:auto;background:white;padding:34px;border-radius:24px;box-shadow:0 20px 70px rgba(15,23,42,.15)}}h1{{margin:0;font-size:30px}}h2{{margin-top:28px;border-bottom:2px solid #0f172a;padding-bottom:8px}}.grid{{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-top:22px}}.card{{background:#f8fafc;border:1px solid #cbd5e1;border-radius:18px;padding:16px}}.card b{{display:block;font-size:28px}}table{{width:100%;border-collapse:collapse;margin-top:12px}}th,td{{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:13px}}th{{background:#0f172a;color:white}}.actions{{max-width:1000px;margin:0 auto 14px;display:flex;gap:10px}}button{{background:#075985;color:white;border:0;border-radius:12px;padding:12px 18px;font-weight:800}}@media print{{body{{background:white;padding:0}}.actions{{display:none}}.page{{box-shadow:none;border-radius:0}}}}</style></head><body><div class='actions'><button onclick='window.print()'>Print / Save as PDF</button></div><section class='page'><p><b>NIGERIAN AIR FORCE PERSONNEL SEPARATION SYSTEM</b></p><h1>PMG Command Report</h1><p>Generated: {esc(summary['generatedAt'])}</p><div class='grid'><div class='card'>All<b>{summary['totals']['all']}</b></div><div class='card'>Pending<b>{summary['totals']['pending']}</b></div><div class='card'>Completed<b>{summary['totals']['completed']}</b></div><div class='card'>Archived<b>{summary['totals']['archived']}</b></div><div class='card'>Rejected<b>{summary['totals']['rejected']}</b></div></div>{table('PMG Status Breakdown', summary['pmgCounts'])}{table('PAG Clearance Breakdown', summary['pagCounts'])}{table('PIG Clearance Breakdown', summary['pigCounts'])}{table('Certificate Pickup Locations', summary['pickupCounts'])}{table('Top Units/Bases', summary['unitCounts'])}<h2>Pending Case Watchlist</h2><table><tr><th>Name</th><th>Svc No</th><th>Unit</th><th>PMG</th><th>PAG</th><th>PIG</th></tr>{pending}</table></section></body></html>"""
    audit(db, staff.role, staff.display_name, 'Generated printable PMG command report', 'report', None, f'{len(rows)} records')
    db.commit()
    return HTMLResponse(html)

@router.get("/api/admin/reports/applications.csv")
def applications_csv(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows = db.query(Application).order_by(Application.created_at.desc()).all()
    all_items = [build_application(r, db) or {} for r in rows]
    priority = ['id','fullName','serviceNo','rank','afs','lastUnit','phone','email','permanentHomeAddress','stateOfOrigin','lgaOfOrigin','certificateCollectionLocation','rejectionReason','rejectedBy','rejectedAt','status','pmgStatus','pagStatus','pigStatus','form9bStatus','applicantForm9bStatus','nhisStatus','mortgageStatus','submittedAt','updatedAt','completedAt','archivedAt']
    keys = []
    for k in priority:
        if any(k in item for item in all_items): keys.append(k)
    for item in all_items:
        for k, v in item.items():
            if k not in keys and not isinstance(v, (dict, list)):
                keys.append(k)
    buf = StringIO(); writer = csv.writer(buf); writer.writerow([labelize_backend(k) for k in keys])
    for item in all_items:
        writer.writerow([item.get(k, '') for k in keys])
    audit(db, staff.role, staff.display_name, "Exported full applications CSV", "report", None, f"{len(all_items)} records")
    db.commit()
    return Response(content=buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=naf_applications_full_report.csv"})



@router.get('/api/admin/reports/applications-preview')
def applications_report_preview(search: Optional[str] = None, status: Optional[str] = None, page: int = 1, page_size: int = 20, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    """Paginated report preview. CSV exports remain full export; UI previews use 20 rows per page."""
    require_pmg_admin(staff)
    page = max(1, int(page or 1)); page_size = min(max(1, int(page_size or 20)), 100)
    rows = db.query(Application).order_by(Application.created_at.desc()).all()
    items = [build_application(r, db) or {} for r in rows]
    if search:
        needle = search.strip().lower()
        items = [x for x in items if needle in f"{x.get('fullName','')} {x.get('serviceNo','')} {x.get('rank','')} {x.get('lastUnit','')} {x.get('status','')} {x.get('pmgStatus','')} {x.get('pagStatus','')} {x.get('pigStatus','')}".lower()]
    if status and status != 'all':
        needle = status.strip().lower()
        items = [x for x in items if needle in f"{x.get('status','')} {x.get('pmgStatus','')} {x.get('pagStatus','')} {x.get('pigStatus','')}".lower()]
    total = len(items); start = (page - 1) * page_size
    paged = items[start:start + page_size]
    return {"records": [sanitize_application_for_staff(x, staff.role) for x in paged], "pagination": {"page": page, "pageSize": page_size, "total": total, "pages": max(1, (total + page_size - 1)//page_size)}}
