DESTDIR?=
LOCALBASE?=	/usr/local
COLLECTOR?=	${.CURDIR}/../target/release/hardware-health
COLLECTOR_PATH=	${LOCALBASE}/libexec/hardware-health
LICENSE_PATH=	${LOCALBASE}/share/licenses/os-hardware-health

.PHONY: install plist

install:
	@test "`uname -s`" = FreeBSD || { echo "Stage this package on FreeBSD" >&2; exit 1; }
	@test -x "${COLLECTOR}" || { echo "Build the native release collector with cargo build --locked --release first" >&2; exit 1; }
	install -d "${DESTDIR}${LOCALBASE}/libexec"
	install -m 0555 "${COLLECTOR}" "${DESTDIR}${COLLECTOR_PATH}"
	install -d "${DESTDIR}${LICENSE_PATH}"
	install -m 0444 "${.CURDIR}/../LICENSE" "${.CURDIR}/../NOTICE" \
		"${.CURDIR}/../ATTRIBUTION.md" "${DESTDIR}${LICENSE_PATH}"

plist:
	@echo "${COLLECTOR_PATH}"
	@echo "${LICENSE_PATH}/LICENSE"
	@echo "${LICENSE_PATH}/NOTICE"
	@echo "${LICENSE_PATH}/ATTRIBUTION.md"
