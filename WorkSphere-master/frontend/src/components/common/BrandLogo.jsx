const BrandLogo = ({ className = '', alt = 'WorkSphere' }) => (
  <img
    src="/assets/worksphere-logo.png"
    alt={alt}
    className={`brand-logo ${className}`.trim()}
  />
)

export default BrandLogo
