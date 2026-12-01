#!/usr/bin/env python3
"""Extract vector fretboard diagrams to a private directory. PDF text may be outlined."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import hashlib
import io
import json
import os
from pathlib import Path
import re
from statistics import median
import subprocess
import sys
import time

import fitz
from PIL import Image, ImageOps

TUNINGS = {
    "openD": [38, 45, 50, 54, 57, 62],
    "openG": [38, 43, 50, 55, 59, 62],
    "dadgad": [38, 45, 50, 55, 57, 62],
}
KINDS = {"standard shapes": "Standard Shapes", "alternate shapes": "Alternate Shapes"}
NATURAL = dict(zip("CDEFGAB", [0, 2, 4, 5, 7, 9, 11]))
DEGREES = {"I": 0, "ii": 2, "iii": 4, "IV": 5, "V": 7, "vi": 9, "vii": 11}
EXPECTED = {
    "": {0, 4, 7}, "m": {0, 3, 7}, "5": {0, 7},
    "sus2": {0, 2, 7}, "sus4": {0, 5, 7}, "sus": {0, 5, 7},
    "add9": {0, 2, 4, 7}, "add11": {0, 4, 5, 7}, "madd11": {0, 3, 5, 7},
    "add4": {0, 4, 5, 7}, "madd9": {0, 2, 3, 7},
    "6": {0, 4, 7, 9}, "m6": {0, 3, 7, 9}, "7": {0, 4, 7, 10},
    "maj7": {0, 4, 7, 11}, "m7": {0, 3, 7, 10}, "m7add11": {0, 3, 5, 7, 10},
    "9": {0, 2, 4, 7, 10}, "maj9": {0, 2, 4, 7, 11}, "m9": {0, 2, 3, 7, 10},
    "m11": {0, 2, 3, 5, 7, 10}, "7sus4": {0, 5, 7, 10}, "sus4add9": {0, 2, 5, 7},
    "madd9add11": {0, 2, 3, 5, 7}, "m7add9add11": {0, 2, 3, 5, 7, 10},
    "maj7add11": {0, 4, 5, 7, 11}, "maj7add9": {0, 2, 4, 7, 11},
    "6sus2": {0, 2, 7, 9}, "maj7sus2": {0, 2, 7, 11}, "madd6": {0, 3, 7, 9},
    "m7b6": {0, 3, 7, 8, 10}, "5addb6": {0, 7, 8},
    "addb6": {0, 4, 7, 8}, "maddb6": {0, 3, 7, 8},
}


@dataclass
class Grid:
    rect: fitz.Rect
    strings: list
    lines: list
    nut: bool

    @property
    def dx(self):
        return median(b - a for a, b in zip(self.strings, self.strings[1:]))

    @property
    def dy(self):
        return median(b - a for a, b in zip(self.lines, self.lines[1:]))


def center(rect):
    return ((rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2)


def near(a, b, delta):
    return abs(a - b) <= delta


def black(path):
    color = path.get("fill") or path.get("color")
    return color is not None and max(color) < 0.25


def detect_grids(drawings):
    """Detect six equally spaced parallel strings and four or more fret cells."""
    vertical = defaultdict(list)
    for path in drawings:
        rect = path["rect"]
        if path["type"] == "s" and black(path) and len(path["items"]) == 1 and path["items"][0][0] == "l":
            if rect.height > 4 and rect.width < rect.height * .005:
                vertical[(round(rect.y0, 2), round(rect.y1, 2))].append(rect.x0)
    grids = []
    for (top, bottom), xs in vertical.items():
        xs = sorted(set(xs))
        height = bottom - top
        for start in range(len(xs) - 5):
            strings = xs[start:start+6]
            left, right = strings[0], strings[-1]
            gap = (right - left) / 5
            if gap < height * .08 or gap > height * .32:
                continue
            if any(not near(b - a, gap, gap * .22) for a, b in zip(strings, strings[1:])):
                continue
            horizontal = []
            for path in drawings:
                r = path["rect"]
                if r.height > gap * .27 or r.width < 5 * gap * .94 or path["type"] == "s":
                    continue
                if near(r.x0, left, gap * .13) and near(r.x1, right, gap * .13) and top-.2 <= r.y0 <= bottom+.2:
                    if not any(near(r.y0, p["rect"].y0, gap*.10) for p in horizontal):
                        horizontal.append(path)
            horizontal.sort(key=lambda p: p["rect"].y0)
            lines = [p["rect"].y0 for p in horizontal]
            if len(lines) < 4 or not near(lines[0], top, gap * .16) or not near(lines[-1], bottom, gap * .24):
                continue
            step = median(b - a for a, b in zip(lines, lines[1:]))
            if any(not near(b-a, step, step*.23) for a,b in zip(lines,lines[1:])):
                continue
            grids.append(Grid(fitz.Rect(left,top,right,bottom),strings,lines,black(horizontal[0])))
    # Anchor rows by nearby top edges because hand-placed diagrams can differ slightly.
    rows = []
    for grid in sorted(grids, key=lambda g: g.rect.y0):
        if not rows or abs(grid.rect.y0 - rows[-1][0].rect.y0) > grid.dy * .45:
            rows.append([])
        rows[-1].append(grid)
    return [sorted(row, key=lambda g: g.rect.x0) for row in rows]


def detect_marks(grid, drawings):
    rect, dx, dy = grid.rect, grid.dx, grid.dy
    marks, barres, labels, issues = [[] for _ in grid.strings], [], [], []
    for path in drawings:
        if not black(path):
            continue
        r = path["rect"]
        x, y = center(r)
        if not rect.y0-dy*.85 < y < rect.y1+dy*.05:
            continue
        ops = "".join(i[0][0] for i in path["items"])
        string = min(range(6), key=lambda i: abs(grid.strings[i]-x))
        row = next((i for i in range(len(grid.lines)-1) if grid.lines[i] < y < grid.lines[i+1]), None)
        if (row is not None and rect.x0-dx*1.35 < x < rect.x0-dx*.48 and
                .16 < r.width/dx < 1 and .18 < r.height/dy < .53 and path["type"] == "f"):
            labels.append((row,r))
            continue
        if not rect.x0-dx*.43 <= x <= rect.x1+dx*.43:
            continue
        if row is not None and ops == "cccc" and path["type"] == "f" and r.width > dx*.78 and r.height < dy*.8:
            ends = [min(range(6), key=lambda i: abs(s-grid.strings[i])) for s in (r.x0,r.x1)]
            if ends[0] < ends[1]:
                barres.append((row,*ends))
            continue
        if not near(x,grid.strings[string],dx*.24):
            continue
        if ops == "cccc" and .33 < r.width/dx < .86 and .70 < r.height/r.width < 1.30:
            if row is not None and path["type"] in ("f","fs"):
                low, high = grid.lines[row:row+2]
                if not near(y,(low+high)/2,dy*.28):
                    issues.append("off_center_dot")
                marks[string].append(("pressed",row,x,y))
            elif y < rect.y0 and path["type"] == "s":
                marks[string].append(("open",None,x,y))
        if y < rect.y0 and .30 < r.width/dx < .88 and .21 < r.height/dy < .65 and ops != "cccc":
            if (path["type"] == "s" and ops in ("l","ll","llll")) or (path["type"] == "f" and ops.count("l") >= 8):
                if path["type"] == "f" or len(ops) > 1:
                    marks[string].append(("muted",None,x,y))
                else:
                    # Diagonal X strokes arrive as two vector paths with the same center.
                    (a,b) = path["items"][0][1:]
                    marks[string].append(("slash+" if (a.x-b.x)*(a.y-b.y)>0 else "slash-",None,x,y))
    for group in marks:
        if {"slash+","slash-"} <= {m[0] for m in group}:
            slash = next(m for m in group if m[0] == "slash+")
            group[:] = [m for m in group if not m[0].startswith("slash")] + [("muted",*slash[1:])]
    return marks, barres, labels, issues


def resolve_barres(marks, arcs, issues):
    barres = []
    for arc,first,last in arcs:
        endpoints = [{row for kind,row,_,_ in marks[i] if kind == "pressed"} for i in (first,last)]
        rows = endpoints[0] & endpoints[1] & {arc,arc+1}
        if len(rows) == 1:
            barres.append((rows.pop(),first,last))
        else:
            issues.append("ambiguous_barre")
    return barres


def relative_frets(marks, barres, issues):
    result = []
    for i, marks_on_string in enumerate(marks):
        values = {(kind,row) for kind,row,_,_ in marks_on_string}
        covering = [row for row,first,last in barres if first <= i <= last]
        if len(values) > 1:
            issues.append("multiple_marks")
        kind, row = next(iter(values)) if len(values) == 1 else ("unknown",None)
        if kind == "pressed":
            if covering and max(covering) > row:
                issues.append("barre_crosses_lower_fret")
            result.append(("fretted",row))
        elif kind in ("muted","open"):
            if covering:
                issues.append("barre_crosses_"+kind)
            result.append((kind,None))
        elif covering and not values:
            result.append(("fretted",max(covering)))
        else:
            issues.append("missing_or_ambiguous_string")
            result.append(("unknown",None))
    return result


def grouped_labels(labels, dx):
    groups = defaultdict(list)
    for row, rect in labels:
        groups[row].append(rect)
    for row, boxes in sorted(groups.items()):
        bounds = fitz.Rect(boxes[0])
        for box in boxes[1:]:
            bounds |= box
        if bounds.width < dx*1.15:
            yield row, bounds


def vector_key(drawings, bounds, mode):
    parts = []
    for path in drawings:
        r = path["rect"]
        if black(path) and path["type"] == "f" and bounds.contains(r):
            parts.append((round(r.x0-bounds.x0,1),round(r.y0-bounds.y0,1),
                          round(r.width,2),round(r.height,2),"".join(i[0][0] for i in path["items"])))
    if not parts:
        return None
    center_x = min(p[0] for p in parts)
    center_y = min(p[1] for p in parts)
    return mode, tuple(sorted((round(x-center_x,1),round(y-center_y,1),w,h,ops) for x,y,w,h,ops in parts))


def clip_png(page, bounds, zoom=7):
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom,zoom),clip=bounds,colorspace=fitz.csGRAY)
    image = Image.frombytes("L",(pix.width,pix.height),pix.samples)
    image = ImageOps.expand(image,border=12,fill=255)
    buffer = io.BytesIO()
    image.save(buffer,format="PNG")
    return buffer.getvalue()


def read_ocr(job):
    key, blob = job
    mode = key[0]
    command = ["tesseract","stdin","stdout","--psm", "6" if mode == "header" else "7"]
    if mode == "number":
        command.extend(["-c","tessedit_char_whitelist=0123456789"])
    result = subprocess.run(command,input=blob,capture_output=True,check=True)
    return key, result.stdout.decode().strip()


def normalize_reference(raw):
    text = re.sub(r"\s+", "", raw).replace("♯","#").replace("♭","b")
    match = re.fullmatch(r"([A-G])([#b]?)([^/]*)(?:/([A-G][#b]?))?",text)
    if not match:
        return None
    letter,acc,suffix,bass = match.groups()
    suffix = suffix.replace("(","").replace(")","").replace("min","m")
    suffix = suffix.replace("add2,4","add9add11").replace("add4","add11").replace("add2","add9")
    if suffix.startswith("M"):
        suffix = "maj"+suffix[1:]
    expected = EXPECTED.get(suffix)
    if expected is None:
        return None
    root = note_pc(letter+acc)
    return text,root,expected,note_pc(bass) if bass else None


def note_pc(symbol):
    return (NATURAL[symbol[0]] + symbol.count("#") - symbol.count("b")) % 12


def pitch_name(pc, flat=False):
    return ("C Db D Eb E F Gb G Ab A Bb B" if flat else "C C# D D# E F F# G G# A A# B").split()[pc]


def header_context(raw):
    lines = raw.splitlines()
    if not lines:
        return None,None
    kind = next((v for k,v in KINDS.items() if any(k in line.lower() for line in lines)),None)
    match = re.search(r"([A-G][#b♯♭]?)\s+Major\s*[-–—]?\s*(.*)",lines[0],re.I)
    if not match:
        return kind,None
    key, sequence = match.groups()
    key = key.replace("♯","#").replace("♭","b")
    # OCR frequently swaps upper-case I and lower-case l in the Roman numerals.
    degrees = sequence.split()
    roman_alias = {"1":"I","l":"I","11":"ii","111":"iii","iti":"iii","ili":"iii",
                   "TV":"IV","lV":"IV","Ti":"iii","Tit":"iii","ui":"ii"}
    degrees = [roman_alias.get(token,token) for token in degrees]
    if len(degrees) != 4 or any(n not in DEGREES for n in degrees):
        return kind,None
    return kind,{"key":key,"degrees":degrees}


def label_bounds(grid, drawings):
    rect, dx, dy = grid.rect, grid.dx, grid.dy
    middle,_ = center(rect)
    candidates = [
        path["rect"] for path in drawings
        if black(path) and path["type"] == "f"
        and abs(center(path["rect"])[0]-middle) < dx*2.35
        and rect.y0-dy*1.72 < center(path["rect"])[1] < rect.y0-dy*.74
        and path["rect"].height < dy*.60
        and path["rect"].width > dx*.12
    ]
    if not candidates:
        return None
    nearest = min(candidates,key=lambda r: abs(center(r)[0]-middle)+abs(center(r)[1]-(rect.y0-dy*1.1)))
    baseline = center(nearest)[1]
    matches = [r for r in candidates if abs(center(r)[1]-baseline) < dy*.22]
    bounds = fitz.Rect(matches[0])
    for rect in matches[1:]:
        bounds |= rect
    return fitz.Rect(bounds.x0-.45,bounds.y0-.40,bounds.x1+.45,bounds.y1+.40)


def background_count(page, drawings):
    count = 0
    for path in drawings:
        r = path["rect"]
        fill = path.get("fill")
        if (path["type"] == "f" and fill and min(fill) > .98 and r.height > 0
                and [item[0] for item in path["items"]] in (["l"]*4,["re"])
                and .64 < r.width/r.height < 1.35
                and .06 < r.width/page.rect.width < .18
                and .04 < r.height/page.rect.height < .14):
            count += 1
    return count


def extract_geometry(doc, tuning, jobs):
    pages, records = [], []
    for page in doc:
        drawings = page.get_drawings()
        rows = detect_grids(drawings)
        backplates = background_count(page,drawings)
        if not rows and not backplates:
            continue
        if not rows:
            pages.append({"page":page.number+1,"grids":0,"backplates":backplates,"rows":[]})
            continue
        def register(bounds, mode):
            key = vector_key(drawings,bounds,mode) if bounds is not None else None
            if key is not None and key not in jobs:
                jobs[key] = clip_png(page,bounds,5 if mode == "header" else 8)
            return key
        first = rows[0][0]
        last = rows[0][-1]
        top = min(g.rect.y0 for g in rows[0])
        header = register(fitz.Rect(first.rect.x0,top-first.dy*5.7,last.rect.x1,top-first.dy*2.7),"header")
        page_count = sum(map(len,rows))
        pages.append({"page":page.number+1,"grids":page_count,"backplates":backplates,"rows":[len(row) for row in rows]})
        for row_index,row in enumerate(rows):
            for col,grid in enumerate(row):
                marks,barres,labels,issues = detect_marks(grid,drawings)
                resolved = resolve_barres(marks,barres,issues)
                frets = relative_frets(marks,resolved,issues)
                rect,dx,dy = grid.rect,grid.dx,grid.dy
                title = register(label_bounds(grid,drawings),"chord")
                digits = []
                for r,bounds in grouped_labels(labels,dx):
                    bounds = fitz.Rect(bounds.x0-.55,bounds.y0-.55,bounds.x1+.55,bounds.y1+.55)
                    digits.append((r,register(bounds,"number"),list(bounds)))
                records.append({
                    "tuning":tuning,"page":page.number+1,"option":row_index+1,"column":col+1,
                    "rect":list(rect),"relative":frets,"barres_raw":barres,"resolved_barres":resolved,"marks":marks,"digits":digits,
                    "nut":grid.nut,"header":header,"label":title,"issues":issues,
                    "distribution":"private",
                })
    return pages,records


def guitar_traits(frets, sounding, barres):
    pressed = [f for f in frets if f > 0]
    low, high = (min(pressed),max(pressed)) if pressed else (0,0)
    covered = {i for bar in barres for i in range(bar["first"],bar["last"]+1)
               if frets[i] == bar["fret"]}
    fingers = len(pressed)-len(covered)+len(barres)
    cost = fingers*1.35+(high-low)*(1.25 if low <= 3 else .9)+len(barres)*.85+high*.07
    return {
        "difficulty": "Fácil" if cost < 5 else "Media" if cost < 9 else "Alta",
        "neck_zone": {"start":low,"end":high},
        "sonic_traits": {
            "unisons":len(sounding)-len(set(sounding)),
            "octaves":any(n+12 in sounding for n in sounding),
            "open_pedal":frets.count(0) >= 2,
        },
    }


def finalize(record, ocr, reviewed_header=None):
    result = record.copy()
    issues = result["issues"] = sorted(set(record["issues"]))
    raw_header = reviewed_header or ocr.get(result["header"],"")
    result.pop("header")
    kind, context = header_context(raw_header)
    result["type"] = kind
    result["progression"] = context
    result["header_reading"] = raw_header
    if not kind or not context:
        issues.append("unverified_progression")
    raw_label = ocr.get(result.pop("label"),"")
    ref = normalize_reference(raw_label)
    result["label_reading"] = raw_label
    result["editorial_label"] = ref[0] if ref else None
    result["sound_name"] = None
    expected_root = None
    expected = None
    if context and 1 <= result["column"] <= 4:
        degree = context["degrees"][result["column"]-1]
        expected_root = (note_pc(context["key"])+DEGREES[degree])%12
        if degree.islower():
            expected = {0,3,7}
        else:
            expected = {0,4,7}
    result["reference_pitch_class"] = expected_root
    result["reference_chord"] = None
    if context and expected_root is not None:
        step = list(DEGREES).index(context["degrees"][result["column"]-1])
        letters = "CDEFGAB"
        letter = letters[(letters.index(context["key"][0])+step)%7]
        accidental = {0:"",1:"#",11:"b"}.get((expected_root-NATURAL[letter])%12)
        if accidental is not None:
            result["reference_chord"] = letter+accidental+("m" if expected == {0,3,7} else "")
    result["reference_intervals"] = sorted(expected) if expected is not None else None
    if not ref:
        issues.append("unverified_editorial_label")
    elif expected_root is not None and ref[1] != expected_root:
        issues.append("label_progression_root_mismatch")

    start_candidates = set()
    readings = []
    for row,key,bounds in result.pop("digits"):
        value = ocr.get(key,"")
        readings.append({"row":row,"value":value,"rect":bounds})
        if not value.isnumeric() or not 1 <= int(value)-row <= 23:
            issues.append("unverified_fret_number")
            continue
        start_candidates.add(int(value)-row)
    result["fret_number_readings"] = readings
    if result["nut"]:
        start_candidates.add(1)
    if len(start_candidates) != 1:
        issues.append("ambiguous_initial_fret" if start_candidates else "missing_initial_fret")
    start = next(iter(start_candidates)) if len(start_candidates) == 1 else None
    result["start_fret"] = start
    frets = [0 if kind == "open" else -1 if kind == "muted" else start+row
             if kind == "fretted" and start is not None else None for kind,row in result["relative"]]
    result["frets"] = frets
    result["barres"] = [
        {"fret":start+row,"first":first,"last":last}
        for row,first,last in result.pop("resolved_barres") if start is not None
    ]
    if all(f is not None and -1 <= f <= 24 for f in frets) and sum(f >= 0 for f in frets) >= 2:
        midi = [t+f if f >= 0 else None for t,f in zip(TUNINGS[result["tuning"]],frets)]
        sounding = [n for n in midi if n is not None]
        root = ref[1] if ref else expected_root
        result.update(
            note_names=[pitch_name(n%12,"b" in (raw_label[:2] or ""))+str(n//12-1) for n in sorted(sounding)],
            source="book_vector",
            role="principal" if result["type"] == "Standard Shapes" else "complementaria",
            id=result["tuning"]+":"+"-".join("x" if f < 0 else str(f) for f in frets),
            midi_by_string=midi,midi=sorted(sounding),pitch_classes=sorted({n%12 for n in sounding}),
            bass=min(sounding),top=max(sounding),
            intervals=sorted({(n-root)%12 for n in sounding}) if root is not None else None,
            open_strings=[6-i for i,f in enumerate(frets) if f == 0],
            muted_strings=[6-i for i,f in enumerate(frets) if f < 0],
            **guitar_traits(frets,sounding,result["barres"]),
        )
        if ref:
            observed = set(result["intervals"])
            # An editorial shape may omit chord tones. Check against the reference
            # while allowing intentional incomplete forms with at least two pitch classes.
            missing = ref[2]-observed
            extra = observed-ref[2]
            result["sound_name"] = ref[0] if not missing and not extra else None
            if result["sound_name"] and ref[3] is None and result["bass"]%12 != ref[1]:
                result["sound_name"] += "/"+pitch_name(result["bass"]%12,"b" in ref[0][:2])
            result["extensions"] = sorted(observed & (ref[2] - {0,3,4,7}))
            result["omissions"] = sorted(missing)
            result["outside_label"] = sorted(extra)
            if extra or 0 not in observed or len(observed) < 2 or (ref[3] is not None and result["bass"]%12 != ref[3]):
                issues.append("label_midi_disagreement")
            elif len(missing) > 1:
                issues.append("editorial_omission_requires_review")
    else:
        issues.append("incomplete_fingering")
    result["issues"] = sorted(set(issues))
    result["validation"] = "algorithmic" if not issues else "manual_review"
    return result


def diagnostics(doc, records, output):
    candidates = []
    for kind in KINDS.values():
        sub = [r for r in records if r["type"] == kind]
        if sub:
            candidates.extend([sub[0]["page"],next((r["page"] for r in sub if r["issues"]),sub[-1]["page"])])
    if not candidates and records:
        candidates = [records[0]["page"],records[-1]["page"]]
    for number in sorted(set(candidates)):
        page = doc[number-1]
        for record in [r for r in records if r["page"] == number]:
            rect = fitz.Rect(record["rect"])
            color = (.82,.22,.11) if record["issues"] else (.1,.45,.82)
            page.draw_rect(rect,color=color,width=.65,overlay=True)
            for marks in record["marks"]:
                for _,_,x,y in marks:
                    page.draw_circle((x,y),3.7,color=color,width=.55,overlay=True)
            for bar in record["barres"]:
                step = (rect.x1-rect.x0)/5
                y = rect.y0+(bar["fret"]-record["start_fret"]+.5)*(rect.y1-rect.y0)/4
                page.draw_line((rect.x0+step*bar["first"],y),(rect.x0+step*bar["last"],y),color=(.16,.56,.27),width=.9)
            for reading in record["fret_number_readings"]:
                page.draw_rect(fitz.Rect(reading["rect"]),color=(.54,.18,.7),width=.5,overlay=True)
            page.insert_text((rect.x0,rect.y1+6)," ".join("?" if f is None else "x" if f < 0 else str(f)
                             for f in record["frets"]),fontsize=4.5,color=color,overlay=True)
        page.get_pixmap(matrix=fitz.Matrix(2.4,2.4)).save(output/f"{records[0]['tuning']}-{number:02d}.png")


def write_json(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")


def write_atlas(output,jobs,ids,ocr):
    from PIL import ImageDraw
    mapping = {}
    for mode in ("header","chord","number"):
        entries = [key for key in jobs if key[0] == mode]
        for offset in range(0,len(entries),60):
            picked = entries[offset:offset+60]
            columns = 3 if mode == "header" else 6
            width,height = (370,67) if mode == "header" else (160,52)
            sheet = Image.new("RGB",(columns*width,((len(picked)+columns-1)//columns)*height),"white")
            draw = ImageDraw.Draw(sheet)
            for i,key in enumerate(picked):
                label = mode[0]+str(offset+i+1)
                mapping[label] = {"id":ids[key],"ocr":ocr.get(key,"")}
                image = Image.open(io.BytesIO(jobs[key])).convert("RGB")
                image.thumbnail((width-30,height-12))
                x,y = (i%columns)*width,(i//columns)*height
                sheet.paste(image,(x+27,y+2))
                draw.text((x+1,y+2),label,fill="black")
                draw.line((x,y+height-1,x+width,y+height-1),fill="#dddddd")
            sheet.save(output/f"atlas-{mode}-{offset//60+1}.png")
    write_json(output/"atlas-index.json",mapping)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for tuning in TUNINGS:
        parser.add_argument("--"+tuning, type=Path)
    parser.add_argument("--out",required=True,type=Path,help="Private directory outside the Git repository")
    parser.add_argument("--workers",type=int,default=5)
    parser.add_argument("--reviewed-labels",type=Path,help="Private JSON of visually verified transcriptions by crop identifier")
    parser.add_argument("--reviewed-headings",type=Path,help="Private JSON of headings by source SHA-256 and physical page")
    parser.add_argument("--atlas",action="store_true",help="Save private visual review atlases")
    parser.add_argument("--ocr-cache",type=Path,help="Persistent private cache mapped by vector fingerprint")
    args = parser.parse_args()
    start = time.monotonic()
    sources = {t:getattr(args,t) for t in TUNINGS if getattr(args,t)}
    if not sources:
        parser.error("Pass at least one PDF")
    output = args.out.resolve()
    repo = Path(__file__).resolve().parents[1]
    if output.is_relative_to(repo):
        parser.error("Use a private output directory outside the repository")
    if args.ocr_cache and args.ocr_cache.resolve().is_relative_to(repo):
        parser.error("Place the OCR cache outside the repository")
    os.umask(0o077)
    output.mkdir(parents=True,exist_ok=True)
    (output/"diagnostics").mkdir(exist_ok=True)
    jobs = {}
    geometry = {}
    for tuning,path in sources.items():
        with fitz.open(path) as doc:
            pages, rows = extract_geometry(doc,tuning,jobs)
            with path.open("rb") as stream:
                checksum = hashlib.file_digest(stream,"sha256").hexdigest()
            metadata = {
                "pages":len(doc),
                "sha256":checksum,
                "diagram_pages":len(pages),
                "grids":len(rows),
                "backplates":sum(page["backplates"] for page in pages),
                "grid_disagreements":sum(page["grids"] != page["backplates"] for page in pages),
                "page_inventory":pages,
            }
            geometry[tuning] = (metadata,rows)
            print(f"{tuning} pages={len(doc)} grids={len(rows)} diagram_pages={len(pages)}",flush=True)
    print("Crops by mode:",dict(Counter(key[0] for key in jobs)),flush=True)
    cache = args.ocr_cache
    cached = json.loads(cache.read_text()) if cache and cache.is_file() else {}
    ids = {key:hashlib.sha256(repr(key).encode()).hexdigest() for key in jobs}
    ocr = {key:cached[identifier] for key,identifier in ids.items() if identifier in cached}
    os.environ.setdefault("OMP_THREAD_LIMIT","1")
    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        for key,text in executor.map(read_ocr,((key,blob) for key,blob in jobs.items() if key not in ocr)):
            ocr[key] = text
    if cache:
        write_json(cache,{**cached,**{ids[key]:value for key,value in ocr.items()}})
    if args.atlas:
        write_atlas(output,jobs,ids,ocr)
    if args.reviewed_labels:
        cert = json.loads(args.reviewed_labels.read_text())
        ocr.update({key:cert[identifier] for key,identifier in ids.items() if identifier in cert})
    reviewed_headings = json.loads(args.reviewed_headings.read_text()) if args.reviewed_headings else {}
    summaries = {}
    for tuning,(metadata,rows) in geometry.items():
        headings = reviewed_headings.get(metadata["sha256"],{})
        records = [finalize(row,ocr,headings.get(str(row["page"]))) for row in rows]
        review = [r for r in records if r["issues"]]
        complete = [r for r in records if "id" in r]
        unique = {}
        for record in complete:
            unique.setdefault(record["id"],[]).append({
                key:record[key] for key in ("page","option","column","type","progression","editorial_label","validation")
            })
        output_unique = {
            v["id"]:{"voicing":v,"references":unique[v["id"]]}
            for v in sorted(complete,key=lambda r: not r["issues"])
        }
        with fitz.open(sources[tuning]) as doc:
            diagnostics(doc,records,output/"diagnostics")
        stats = {**metadata,
                 "extracted":len(complete),"unique":len(unique),
                 "validated":len(records)-len(review),
                 "validated_unique":len({r["id"] for r in records if not r["issues"]}),
                 "needs_review":len(review),
                 "types":dict(Counter(r["type"] for r in records)),
                 "issues":dict(Counter(issue for r in review for issue in r["issues"])),
                 "bars":sum(len(r["barres"]) for r in records)}
        summaries[tuning] = stats
        write_json(output/f"{tuning}-occurrences.json",records)
        write_json(output/f"{tuning}-review.json",review)
        write_json(output/f"{tuning}-unique.json",output_unique)
        print(tuning,{k:v for k,v in stats.items() if k != "page_inventory"},flush=True)
    write_json(output/"summary.json",summaries)
    print(f"PyMuPDF {fitz.VersionBind}; {time.monotonic()-start:.2f} seconds",flush=True)


if __name__ == "__main__":
    main()
