import unittest

import fitz

from scripts.extract_voicings import (
    background_count,
    detect_grids,
    detect_marks,
    finalize,
    grouped_labels,
    header_context,
    relative_frets,
    resolve_barres,
)


class GeometryTest(unittest.TestCase):
    def make_board(self, scale, nut):
        doc = fitz.open()
        page = doc.new_page(width=400*scale,height=500*scale)
        point = lambda x,y: (x*scale,y*scale)
        rectangle = lambda a,b,c,d: fitz.Rect(a*scale,b*scale,c*scale,d*scale)
        page.draw_rect(rectangle(44,55,94,115),color=None,fill=(1,1,1))
        for i in range(6):
            page.draw_line(point(44+10*i,55),point(44+10*i,115))
        for i in range(5):
            y = 55+15*i
            page.draw_rect(rectangle(44,y,94,y+.75),
                           color=None,fill=(0,0,0) if not i and nut else (.55,.55,.55))
        for x in (44,54,94):
            page.draw_circle(point(x,49),3*scale)
        page.draw_line(point(61,46),point(67,52))
        page.draw_line(point(67,46),point(61,52))
        for x in (74,84):
            page.draw_circle(point(x,77.5),3*scale,fill=(0,0,0))
        page.draw_circle(point(69,92.5),3*scale,color=None,fill=(.75,.75,.75))
        return doc,page

    def test_scaled_grids_and_marks(self):
        for scale in (.6,1,2.1):
            with self.subTest(scale=scale):
                doc,page = self.make_board(scale,True)
                with doc:
                    drawings = page.get_drawings()
                    rows = detect_grids(drawings)
                    self.assertEqual(len(rows),1)
                    self.assertEqual(len(rows[0]),1)
                    self.assertEqual(background_count(page,drawings),1)
                    grid = rows[0][0]
                    self.assertTrue(grid.nut)
                    marks,arcs,labels,issues = detect_marks(grid,drawings)
                    self.assertEqual(list(grouped_labels(labels,grid.dx)),[])
                    self.assertEqual(arcs,[])
                    self.assertEqual(relative_frets(marks,[],issues),
                                     [("open",None),("open",None),("muted",None),
                                      ("fretted",1),("fretted",1),("open",None)])
                    self.assertEqual(issues,[])

    def test_barre_requires_same_row_endpoint_evidence(self):
        dot = lambda row: [("pressed",row,0,0)]
        marks = [dot(1),[],dot(3),dot(1),[],[]]
        issues = []
        bar = resolve_barres(marks,[(0,0,3)],issues)
        self.assertEqual(bar,[(1,0,3)])
        self.assertEqual(relative_frets(marks,bar,issues)[1],("fretted",1))
        marks[3] = dot(2)
        self.assertEqual(resolve_barres(marks,[(0,0,3)],issues),[])
        self.assertIn("ambiguous_barre",issues)

    def test_six_marks_do_not_qualify_if_absolute_fret_or_pitch_is_wrong(self):
        base = dict(tuning="openD",column=1,issues=[],header="h",label="c",
                    digits=[(0,"n",[0,0,2,2]),(2,"m",[0,0,2,2])],
                    nut=False,relative=[("fretted",0)]*6,resolved_barres=[])
        ocr = {"h":"G Major - I IV V vi\nStandard Shapes","c":"G","n":"5","m":"7"}
        valid = finalize(base,ocr)
        self.assertEqual(valid["midi_by_string"],[43,50,55,59,62,67])
        self.assertEqual(valid["sound_name"],"G")
        self.assertEqual(valid["validation"],"algorithmic")
        self.assertIsNone(valid["role"])
        self.assertEqual(valid["type"],"Standard Shapes")
        bad = finalize(base,{**ocr,"m":"9"})
        self.assertIn("ambiguous_initial_fret",bad["issues"])
        mismatch = finalize(base,{**ocr,"n":"7","m":"9"})
        self.assertIn("label_midi_disagreement",mismatch["issues"])
        self.assertEqual(mismatch["validation"],"manual_review")
        self.assertEqual(header_context("Invalid")[1],None)


if __name__ == "__main__":
    unittest.main()
