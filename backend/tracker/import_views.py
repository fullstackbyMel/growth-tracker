from django.http import HttpResponse
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .importer import MAX_BYTES, ImportProblem, build_template, parse_workbook
from .plan_views import own_project

XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


class ImportRateThrottle(UserRateThrottle):
    scope = "xlsx_import"  # the 30/hour rate in settings.py


class ImportTemplateView(APIView):
    """Download the Excel template."""

    def get(self, request):
        response = HttpResponse(build_template(), content_type=XLSX_TYPE)
        response["Content-Disposition"] = 'attachment; filename="growth-tracker-tasks-template.xlsx"'
        return response


class ImportPreviewView(APIView):
    """Read and validate an uploaded workbook. Saves NOTHING."""

    parser_classes = [MultiPartParser]
    throttle_classes = [ImportRateThrottle]

    def post(self, request, project_id):
        own_project(request, project_id)  # 404 unless it is your project

        # Refuse an oversized upload before reading it. A little extra room is
        # allowed for the multipart wrapper around the file.
        try:
            declared = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            declared = 0
        if declared > MAX_BYTES + 100_000:
            return Response({"detail": "That file is too large (1 MB at most)."}, status=400)

        upload = request.data.get("file")
        if upload is None or not hasattr(upload, "read"):
            return Response({"detail": "Choose an .xlsx file to upload."}, status=400)
        if not (upload.name or "").lower().endswith(".xlsx"):
            return Response(
                {"detail": "Only .xlsx files are supported. In Excel: File > Save As > Excel Workbook."},
                status=400,
            )
        if upload.size > MAX_BYTES:
            return Response({"detail": "That file is too large (1 MB at most)."}, status=400)
        if upload.read(4) != b"PK\x03\x04":  # an .xlsx is a zip file
            return Response({"detail": "That does not look like a real .xlsx file."}, status=400)
        upload.seek(0)

        try:
            tasks, errors = parse_workbook(upload)
        except ImportProblem as problem:
            return Response({"detail": str(problem)}, status=400)

        return Response({"tasks": tasks, "errors": errors})