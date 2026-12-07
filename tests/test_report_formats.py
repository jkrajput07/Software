from io import BytesIO
from openpyxl import load_workbook
from backend.reports import export_report


def test_excel_formula_like_title_is_literal():
    data,_=export_report(["name"],[["=Sample"]],"xlsx","Projects")
    book=load_workbook(BytesIO(data))
    cell=book.active["A2"]
    assert (cell.value,cell.data_type)==("=Sample","s")
    book.close()


def test_csv_prefix_and_pdf_output():
    rows=[["=Example"],["Project <design>"]]
    csv,_=export_report(["name"],rows,"csv","Projects")
    assert b"'=Example" in csv
    pdf,media=export_report(["name"],rows,"pdf","Projects")
    assert media=="application/pdf" and pdf.startswith(b"%PDF") and b"%%EOF" in pdf
